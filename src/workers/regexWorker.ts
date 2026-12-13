import { runRegexTest, type RegexResult } from '../utils/toolkit';

export interface RegexWorkerRequest {
  id: number;
  pattern: string;
  flags: string;
  testText: string;
}

export interface RegexWorkerResponse {
  id: number;
  result: RegexResult;
}

self.onmessage = (event: MessageEvent<RegexWorkerRequest>) => {
  const { id, pattern, flags, testText } = event.data;
  const result = runRegexTest(pattern, flags, testText);
  const response: RegexWorkerResponse = { id, result };
  self.postMessage(response);
};
