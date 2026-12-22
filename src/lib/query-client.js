import { QueryClient } from '@tanstack/react-query';

export const queryClientInstance = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
    // Try straight away, even offline: our own saves queue on the phone, and the rest say they failed
    mutations: { networkMode: 'always' },
  },
});
