import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AssistantChatComponent } from './assistant-chat/assistant-chat.component';
import { ChatHistoryListComponent } from './chat-history-list/chat-history-list.component';
import { LibraryMatchesComponent } from './library-matches/library-matches.component';

const routes: Routes = [
  { path: '', component: AssistantChatComponent, title: 'Study assistant · Libzy' },
  { path: 'matches', component: LibraryMatchesComponent, title: 'Library matches · Libzy' },
];

@NgModule({
  declarations: [AssistantChatComponent, ChatHistoryListComponent, LibraryMatchesComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class StudyAssistantModule {}
