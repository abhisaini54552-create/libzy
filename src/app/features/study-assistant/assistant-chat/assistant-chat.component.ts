import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { ChatConversation, ChatMessage } from '../../../core/models';
import { AiAssistantService } from '../../../core/services/ai/ai-assistant.service';
import { ChatHistoryService } from '../../../core/services/ai/chat-history.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/api-error';
import { trackRequest } from '../../../core/utils/request-state';

const MAX_LENGTH = 1000;

@Component({
  selector: 'app-assistant-chat',
  standalone: false,
  templateUrl: './assistant-chat.component.html',
  styleUrl: './assistant-chat.component.scss',
})
export class AssistantChatComponent {
  private readonly assistant = inject(AiAssistantService);
  protected readonly history = inject(ChatHistoryService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly connected = this.assistant.connected;
  protected readonly maxLength = MAX_LENGTH;
  protected readonly suggestions = trackRequest(() => this.assistant.suggestions());

  /** Opens on the most recent conversation and keeps the open one while the list changes. */
  protected readonly activeId = linkedSignal<ChatConversation[], string | null>({
    source: this.history.conversations,
    computation: (list, previous) =>
      previous?.value && list.some((c) => c.id === previous.value) ? previous.value : (list[0]?.id ?? null),
  });
  protected readonly active = computed(() => this.history.get(this.activeId()));
  protected readonly messages = computed<ChatMessage[]>(() => this.active()?.messages ?? []);

  protected readonly draft = signal('');
  protected readonly pending = signal(false);
  protected readonly showHistory = signal(false);
  protected readonly canSend = computed(() => {
    const text = this.draft().trim();
    return !!text && text.length <= MAX_LENGTH && !this.pending();
  });

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');
  private request?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    // Keep the latest message in view.
    afterRenderEffect(() => {
      this.messages();
      this.pending();
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  onDraftInput(event: Event): void {
    const area = event.target as HTMLTextAreaElement;
    this.draft.set(area.value);
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight, 180)}px`;
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  send(text: string = this.draft()): void {
    const question = text.trim();
    if (!question || question.length > MAX_LENGTH || this.pending()) return;

    const conversation = this.active() ?? this.history.create();
    this.activeId.set(conversation.id);
    this.history.append(conversation.id, { role: 'user', content: question });
    this.draft.set('');
    const area = this.composer()?.nativeElement;
    if (area) area.style.height = 'auto';
    this.ask(conversation.id, question);
  }

  stop(): void {
    this.request?.unsubscribe();
    this.pending.set(false);
    this.toast.info('Stopped', 'The reply was cancelled.');
  }

  retry(failed: ChatMessage): void {
    const id = this.activeId();
    if (!id || this.pending()) return;
    const msgs = this.messages();
    const index = msgs.findIndex((m) => m.id === failed.id);
    const question = [...msgs.slice(0, index)].reverse().find((m) => m.role === 'user');
    this.history.removeMessage(id, failed.id);
    if (question) this.ask(id, question.content);
  }

  newChat(): void {
    if (this.pending()) this.stop();
    const empty = this.history.conversations().find((c) => !c.messages.length);
    this.activeId.set((empty ?? this.history.create()).id);
    this.showHistory.set(false);
    queueMicrotask(() => this.composer()?.nativeElement.focus());
  }

  open(id: string): void {
    if (this.pending()) this.stop();
    this.activeId.set(id);
    this.showHistory.set(false);
  }

  async remove(id: string): Promise<void> {
    const ok = await this.confirmDialog.ask({
      title: 'Delete this chat?',
      message: 'The conversation will be removed from this device.',
      confirmText: 'Delete',
      tone: 'danger',
      icon: 'delete',
    });
    if (!ok) return;
    if (id === this.activeId() && this.pending()) this.stop();
    this.history.remove(id);
    if (id === this.activeId()) this.activeId.set(this.history.conversations()[0]?.id ?? null);
    this.toast.success('Chat deleted');
  }

  async clearAll(): Promise<void> {
    const ok = await this.confirmDialog.ask({
      title: 'Delete all chats?',
      message: 'Every conversation will be removed from this device. This cannot be undone.',
      confirmText: 'Delete all',
      tone: 'danger',
      icon: 'delete_sweep',
    });
    if (!ok) return;
    this.request?.unsubscribe();
    this.pending.set(false);
    this.history.clear();
    this.activeId.set(null);
    this.toast.success('All chats deleted');
  }

  async copy(message: ChatMessage): Promise<void> {
    try {
      await navigator.clipboard.writeText(message.content);
      this.toast.success('Copied to clipboard');
    } catch {
      this.toast.error('Could not copy', 'Your browser blocked clipboard access.');
    }
  }

  private ask(conversationId: string, question: string): void {
    const context = this.history.get(conversationId)?.messages.slice(0, -1) ?? [];
    this.pending.set(true);
    this.request?.unsubscribe();
    this.request = this.assistant.reply(conversationId, question, context).subscribe({
      next: (reply) => {
        this.history.append(conversationId, { role: 'assistant', content: reply.content, source: reply.source });
        this.pending.set(false);
      },
      error: (err: unknown) => {
        this.history.append(conversationId, {
          role: 'assistant',
          content: errorMessage(err, 'The assistant could not reply right now.'),
          source: 'error',
        });
        this.pending.set(false);
      },
    });
  }
}
