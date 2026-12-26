import { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: false,
  appName: 'Libzy',
  apiUrl: 'http://localhost:8000/api',
  useMockApi: false,
  mockDataPath: 'assets/mock-data',
  mockLatencyMs: 400,
  googleMapsApiKey: '',
  paymentProvider: 'mock',
  razorpayKeyId: '',
  aiEnabled: false,
};
