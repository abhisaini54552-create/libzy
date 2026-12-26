export interface DemoTopic {
  id: string;
  keywords: string[];
  answer: string;
}

/** Prewritten demo content from assets/mock-data/assistant-demo.json. */
export interface DemoAssistantContent {
  suggested: Array<{ icon: string; text: string }>;
  topics: DemoTopic[];
  fallback: string;
}

/** Picks the prewritten topic whose keywords best match the question, or null. */
export function matchDemoTopic(question: string, topics: readonly DemoTopic[]): DemoTopic | null {
  const text = question.toLowerCase();
  let best: DemoTopic | null = null;
  let bestHits = 0;
  for (const topic of topics) {
    const hits = topic.keywords.filter((k) => text.includes(k.toLowerCase())).length;
    if (hits > bestHits) {
      best = topic;
      bestHits = hits;
    }
  }
  return best;
}
