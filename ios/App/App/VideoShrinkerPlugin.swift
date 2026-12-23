import Capacitor

/// `VideoShrinker` for the web side of the app: see `src/lib/media.js`
@objc(VideoShrinkerPlugin)
class VideoShrinkerPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "VideoShrinkerPlugin"
    let jsName = "VideoShrinker"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "shrink", returnType: CAPPluginReturnPromise)]

    /// Answers with the length, and the smaller file unless the video is longer than `maxSeconds`
    @objc func shrink(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"), let source = URL(string: uri), source.isFileURL else {
            call.reject("A file address is needed")
            return
        }
        let maxSeconds = call.getDouble("maxSeconds") ?? .infinity
        Task {
            do {
                let seconds = try await VideoShrinker.seconds(of: source)
                guard seconds <= maxSeconds else {
                    call.resolve(["seconds": seconds])
                    return
                }
                VideoShrinker.removeOldFiles()
                let output = try await VideoShrinker.shrink(source)
                call.resolve(["seconds": seconds, "uri": output.absoluteString])
            } catch {
                call.reject("The video couldn't be made smaller", nil, error)
            }
        }
    }
}

class TribeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(VideoShrinkerPlugin())
    }
}
