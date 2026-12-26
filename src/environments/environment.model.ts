export interface AppEnvironment {
  production: boolean;
  appName: string;
  /** Base URL of the Laravel REST API, e.g. http://localhost:8000/api */
  apiUrl: string;
  /** When true, services read JSON fixtures from `mockDataPath` instead of calling the API. */
  useMockApi: boolean;
  mockDataPath: string;
  mockLatencyMs: number;
  googleMapsApiKey: string;
  /** 'mock' simulates payments in the browser; 'razorpay' opens Razorpay Checkout via the Laravel API. */
  paymentProvider: 'mock' | 'razorpay';
  /** Razorpay public key id (rzp_test_… / rzp_live_…). Never put the key secret here. */
  razorpayKeyId: string;
  /**
   * True once the Laravel API exposes a real LLM behind /api/ai/*. While false (or while
   * useMockApi is on) AI screens run in a clearly labelled demo mode: prewritten tips and
   * rule-based matching, never presented as AI output.
   */
  aiEnabled: boolean;
}
