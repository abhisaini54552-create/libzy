import { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: true,
  appName: 'Libzy',
  apiUrl: '/api',
  useMockApi: true,
  mockDataPath: 'assets/mock-data',
  mockLatencyMs: 300,
  googleMapsApiKey: '',
  paymentProvider: 'mock',
  razorpayKeyId: '',
  aiEnabled: false,
};
