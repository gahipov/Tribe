import AVFoundation

/// Makes a video small enough to post while it still looks sharp on a phone: up to 1080p,
/// 30 pictures a second, H.264 so that every phone can play it. The place it was filmed is left out.
enum VideoShrinker {
    enum Failure: Error { case noVideo, stopped }

    private static let shortSide = 1080.0
    private static let longSide = 1920.0
    private static let bitsPerSecond = 4_500_000.0 // at 1080p, less for smaller pictures
    private static let picturesPerSecond: Int32 = 30

    static func seconds(of source: URL) async throws -> Double {
        try await AVURLAsset(url: source).load(.duration).seconds
    }

    static func shrink(_ source: URL) async throws -> URL {
        let asset = AVURLAsset(url: source)
        guard let video = try await asset.loadTracks(withMediaType: .video).first else { throw Failure.noVideo }

        // The composition turns the picture the right way up and brings HDR down to normal colours
        let composition = try await AVMutableVideoComposition.videoComposition(withPropertiesOf: asset)
        composition.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        composition.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        composition.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        let slowest = CMTime(value: 1, timescale: picturesPerSecond)
        if composition.frameDuration < slowest {
            composition.frameDuration = slowest
            composition.sourceTrackIDForFrameTiming = kCMPersistentTrackID_Invalid // or it keeps the video's own timing
        }

        let size = composition.renderSize
        let scale = min(1, shortSide / min(size.width, size.height), longSide / max(size.width, size.height))
        let width = even(size.width * scale), height = even(size.height * scale)
        let bits = max(1_000_000, bitsPerSecond * Double(width * height) / (shortSide * longSide))

        // Already small: only take the place out
        let current = Double(try await video.load(.estimatedDataRate))
        if scale == 1, current > 0, current <= bits * 1.2 { return try await copy(asset) }

        let output = newFile()
        try await encode(asset, video: video, composition: composition, width: width, height: height, bits: Int(bits), to: output)
        if bytes(output) >= bytes(source) {
            try? FileManager.default.removeItem(at: output)
            return try await copy(asset)
        }
        return output
    }

    private static func encode(_ asset: AVAsset, video: AVAssetTrack, composition: AVVideoComposition, width: Int, height: Int, bits: Int, to output: URL) async throws {
        let reader = try AVAssetReader(asset: asset)
        let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true // so it starts playing before it has all arrived

        let pictures = AVAssetReaderVideoCompositionOutput(videoTracks: [video], videoSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
        ])
        pictures.videoComposition = composition
        pictures.alwaysCopiesSampleData = false
        let pictureInput = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: width,
            AVVideoHeightKey: height,
            AVVideoColorPropertiesKey: [
                AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
                AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
            ],
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: bits,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
                AVVideoExpectedSourceFrameRateKey: Int(picturesPerSecond),
                AVVideoMaxKeyFrameIntervalDurationKey: 2
            ] as [String: Any]
        ])
        guard reader.canAdd(pictures), writer.canAdd(pictureInput) else { throw Failure.stopped }
        reader.add(pictures)
        writer.add(pictureInput)
        var tracks: [(AVAssetReaderOutput, AVAssetWriterInput)] = [(pictures, pictureInput)]

        if let sound = try await asset.loadTracks(withMediaType: .audio).first {
            let format: [String: Any] = [AVFormatIDKey: kAudioFormatLinearPCM, AVNumberOfChannelsKey: 2, AVSampleRateKey: 44_100]
            let soundOutput = AVAssetReaderTrackOutput(track: sound, outputSettings: format)
            let soundInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVNumberOfChannelsKey: 2, AVSampleRateKey: 44_100, AVEncoderBitRateKey: 128_000
            ])
            guard reader.canAdd(soundOutput), writer.canAdd(soundInput) else { throw Failure.stopped }
            reader.add(soundOutput)
            writer.add(soundInput)
            tracks.append((soundOutput, soundInput))
        }
        for (_, input) in tracks { input.expectsMediaDataInRealTime = false }

        guard reader.startReading(), writer.startWriting() else { throw reader.error ?? writer.error ?? Failure.stopped }
        writer.startSession(atSourceTime: .zero)
        await withCheckedContinuation { (finished: CheckedContinuation<Void, Never>) in
            let group = DispatchGroup()
            for (index, (from, to)) in tracks.enumerated() {
                group.enter()
                to.requestMediaDataWhenReady(on: DispatchQueue(label: "tribe.video.\(index)")) {
                    while to.isReadyForMoreMediaData {
                        guard let sample = from.copyNextSampleBuffer(), to.append(sample) else {
                            to.markAsFinished()
                            group.leave()
                            return
                        }
                    }
                }
            }
            group.notify(queue: .global()) { finished.resume() }
        }
        guard reader.status == .completed, writer.status == .writing else {
            let error = reader.error ?? writer.error ?? Failure.stopped
            reader.cancelReading()
            writer.cancelWriting()
            throw error
        }
        await writer.finishWriting()
        guard writer.status == .completed else { throw writer.error ?? Failure.stopped }
    }

    /// The same pictures and sound, without the place
    private static func copy(_ asset: AVAsset) async throws -> URL {
        guard let export = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else { throw Failure.stopped }
        let output = newFile()
        export.outputURL = output
        export.outputFileType = .mp4
        export.shouldOptimizeForNetworkUse = true
        export.metadataItemFilter = .forSharing()
        await export.export()
        guard export.status == .completed else { throw export.error ?? Failure.stopped }
        return output
    }

    private static func even(_ side: Double) -> Int { Int((side / 2).rounded()) * 2 }

    private static func bytes(_ file: URL) -> Int { (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0 }

    private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("tribe-videos", isDirectory: true)

    private static func newFile() -> URL {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder.appendingPathComponent(UUID().uuidString + ".mp4")
    }

    /// Copies from earlier posts. The app has read the last one by the time a new video is picked.
    static func removeOldFiles() { try? FileManager.default.removeItem(at: folder) }
}
