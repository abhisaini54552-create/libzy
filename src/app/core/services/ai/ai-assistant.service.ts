import { Injectable, inject } from '@angular/core';
import { Observable, delay, map, shareReplay } from 'rxjs';
import { AiChatReply, AiChatRequest, ApiResponse, ChatMessage, ReplySource, SuggestedQuestion } from '../../models';
import { DemoAssistantContent, matchDemoTopic } from '../../utils/demo-assistant';
import { stableRandom } from '../../utils/seat-layout';
import { ApiService } from '../api.service';
import { AI_CONNECTED } from './ai-status';

export interface AssistantReply {
  content: string;
  source: ReplySource;
}

/** Messages of context sent with each question. */
const HISTORY_LIMIT = 12;

/**
 * Study assistant. With a connected backend it calls Laravel `POST /api/ai/chat`
 * (which talks to the LLM provider; API keys never reach the browser).
 * Otherwise it answers from prewritten tips and labels every reply as a demo.
 */
@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private readonly api = inject(ApiService);

  readonly connected = AI_CONNECTED;

  private readonly demoContent$ = this.api.mock<DemoAssistantContent>('assistant-demo').pipe(shareReplay(1));

  suggestions(): Observable<SuggestedQuestion[]> {
    return this.demoContent$.pipe(map((content) => content.suggested));
  }

  reply(conversationId: string, message: string, history: readonly ChatMessage[]): Observable<AssistantReply> {
    if (this.connected) {
      const body: AiChatRequest = {
        conversation_id: conversationId,
        message,
        history: history
          .filter((m) => m.source !== 'error')
          .slice(-HISTORY_LIMIT)
          .map(({ role, content }) => ({ role, content })),
      };
      return this.api
        .post<ApiResponse<AiChatReply>>('ai/chat', body)
        .pipe(map((res) => ({ content: res.data.reply, source: 'ai' as const })));
    }

    // Demo mode: a short pause so the loading state is visible, then a prewritten answer.
    const pause = 600 + Math.round(stableRandom(message) * 600);
    return this.demoContent$.pipe(
      map((content) => ({
        content: matchDemoTopic(message, content.topics)?.answer ?? content.fallback,
        source: 'demo' as const,
      })),
      delay(pause),
    );
  }
}
