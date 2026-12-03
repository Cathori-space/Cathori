import { CanceledError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

let sessionId = 0;
let controller = new AbortController();

export const getSessionId = () => sessionId;
export const isCurrentSession = (id: number) => id === sessionId;

export function assertCurrentSession(id: number) {
  if (!isCurrentSession(id)) throw new CanceledError('이전 세션의 요청입니다.');
}

export function rotateSession() {
  sessionId += 1;
  controller.abort();
  controller = new AbortController();
  return sessionId;
}

type CancellationConfig = InternalAxiosRequestConfig & {
  requestSignal?: InternalAxiosRequestConfig['signal'];
  releaseSessionSignal?: () => void;
};

export function installRequestCancellation(client: AxiosInstance, endpoints: ReadonlySet<string>) {
  client.interceptors.request.use((config: CancellationConfig) => {
    if (!endpoints.has(config.url ?? '')) return config;

    // 호출자의 취소 신호를 보관해 세션 취소 신호와 함께 연결한다.
    if (!config.releaseSessionSignal) {
      config.requestSignal = config.signal;
    }
    const requestController = new AbortController();
    const signals = [controller.signal, config.requestSignal];
    const abort = () => requestController.abort();
    signals.forEach((signal) => {
      if (signal?.aborted) abort();
      else signal?.addEventListener?.('abort', abort);
    });
    config.signal = requestController.signal;
    config.releaseSessionSignal = () => {
      signals.forEach((signal) => signal?.removeEventListener?.('abort', abort));
    };
    return config;
  });
  client.interceptors.response.use(
    (response) => {
      const config = response.config as CancellationConfig;
      config.releaseSessionSignal?.();
      return response;
    },
    (error) => {
      const config = error.config as CancellationConfig | undefined;
      config?.releaseSessionSignal?.();
      return Promise.reject(error);
    },
  );
}
