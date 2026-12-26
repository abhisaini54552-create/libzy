import { Pipe, PipeTransform } from '@angular/core';

/** "Aarav Sharma" → "AS" */
@Pipe({ name: 'initials', standalone: false })
export class InitialsPipe implements PipeTransform {
  transform(name: string | null | undefined): string {
    if (!name) {
      return '?';
    }
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }
}
