import { environment } from '../../../../environments/environment';

/**
 * True only when a real AI backend is configured. With the mock API there is no
 * server to run a model, so AI screens stay in demo mode regardless of `aiEnabled`.
 */
export const AI_CONNECTED = environment.aiEnabled && !environment.useMockApi;
