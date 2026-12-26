import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiResponse } from '../../models';
import { ChatConversation, ChatMessage } from '../../models';
import { createId } from '../../utils/id';
import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { StorageService } from '../storage.service';
import { ToastService } from '../toast.service';

const MAX_CONVERSATIONS = 20;
const MAX_MESSAGES = 100;
const TITLE_LENGTH = 48;

/** Chat conversations, kept on this device per signed-in user. */
@Injectable({ providedIn: 'root' })
export class ChatHistoryService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly storage = inject(StorageService);
  private readonly toast = inject(ToastService);

  private readonly items = signal<ChatConversation[]>([]);
  readonly conversations = computed(() => [...this.items()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));

  constructor() {
    effect(() => {
      const user = this.auth.user();
      untracked(() => {
        this.items.set([]);
        if (!user) return;
        if (this.api.useMock) {
          this.items.set(this.storage.get<ChatConversation[]>(this.key(user.id)) ?? []);
          return;
        }
        this.api.get<ApiResponse<ChatConversation[]>>('students/me/assistant/conversations').subscribe({
          next: (res) => this.items.set(res.data),
          error: () => this.toast.error('Could not load chat history', 'Please try again later.'),
        });
      });
    });
  }

  get(id: string | null): ChatConversation | null {
    return this.items().find((c) => c.id === id) ?? null;
  }

  create(): ChatConversation {
    const conversation: ChatConversation = { id: createId('chat'), title: 'New chat', messages: [], updatedAt: new Date().toISOString() };
    this.commit([conversation, ...this.items()].slice(0, MAX_CONVERSATIONS));
    return conversation;
  }

  append(conversationId: string, message: Omit<ChatMessage, 'id' | 'createdAt'>): ChatMessage {
    const full: ChatMessage = { ...message, id: createId('msg'), createdAt: new Date().toISOString() };
    this.commit(
      this.items().map((c) => {
        if (c.id !== conversationId) return c;
        const isFirstQuestion = message.role === 'user' && !c.messages.some((m) => m.role === 'user');
        return {
          ...c,
          title: isFirstQuestion ? toTitle(message.content) : c.title,
          messages: [...c.messages, full].slice(-MAX_MESSAGES),
          updatedAt: full.createdAt,
        };
      }),
    );
    return full;
  }

  removeMessage(conversationId: string, messageId: string): void {
    this.commit(
      this.items().map((c) => (c.id === conversationId ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) } : c)),
    );
  }

  remove(conversationId: string): void {
    this.commit(this.items().filter((c) => c.id !== conversationId));
  }

  clear(): void {
    this.commit([]);
  }

  private commit(next: ChatConversation[]): void {
    this.items.set(next);
    const user = this.auth.user();
    if (!user) return;
    if (this.api.useMock) {
      this.storage.set(this.key(user.id), next);
      return;
    }
    this.api.put<ApiResponse<ChatConversation[]>>('students/me/assistant/conversations', { conversations: next }).subscribe({
      error: () => this.toast.error('Could not save chat history', 'Your latest conversation changes may not be available on other devices.'),
    });
  }

  private key(userId: string): string {
    return `ai-chat.${userId}`;
  }
}

function toTitle(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > TITLE_LENGTH ? `${oneLine.slice(0, TITLE_LENGTH - 1)}…` : oneLine;
}
