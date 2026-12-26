import { Component, computed, input } from '@angular/core';
import { parseRichText } from '../../../core/utils/rich-text';

/** Renders assistant text (a small Markdown subset) through templates, never innerHTML. */
@Component({
  selector: 'app-rich-text',
  standalone: false,
  templateUrl: './rich-text.component.html',
  styleUrl: './rich-text.component.scss',
})
export class RichTextComponent {
  readonly content = input.required<string>();
  protected readonly blocks = computed(() => parseRichText(this.content()));
}
