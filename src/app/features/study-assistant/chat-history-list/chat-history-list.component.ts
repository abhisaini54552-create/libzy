import { Component, input, output } from '@angular/core';
import { ChatConversation } from '../../../core/models';

/** Sidebar listing saved conversations. */
@Component({
  selector: 'app-chat-history-list',
  standalone: false,
  templateUrl: './chat-history-list.component.html',
  styleUrl: './chat-history-list.component.scss',
})
export class ChatHistoryListComponent {
  readonly conversations = input.required<ChatConversation[]>();
  readonly activeId = input<string | null>(null);
  readonly newChat = output<void>();
  readonly openChat = output<string>();
  readonly remove = output<string>();
  readonly clearAll = output<void>();
}
