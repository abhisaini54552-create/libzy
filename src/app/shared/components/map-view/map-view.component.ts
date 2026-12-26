import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { GeoLocation } from '../../../core/models';
import { googleMapsUrl } from '../../../core/utils/geo';

export interface MapMarker extends GeoLocation {
  id: string;
  label: string;
  caption?: string;
}

@Component({
  selector: 'app-map-view',
  standalone: false,
  templateUrl: './map-view.component.html',
  styleUrl: './map-view.component.scss',
})
export class MapViewComponent {
  readonly markers = input.required<MapMarker[]>();
  readonly userLocation = input<GeoLocation | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly height = input('380px');
  readonly markerSelect = output<MapMarker>();
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly activeId = signal<string | null>(null);
  protected readonly activeMarker = computed(
    () => this.markers().find((marker) => marker.id === (this.activeId() ?? this.selectedId())) ?? this.markers()[0] ?? null,
  );
  protected readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const marker = this.activeMarker();
    const point = marker ?? this.userLocation();
    if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
    const url = `https://maps.google.com/maps?q=${point.lat},${point.lng}&z=15&output=embed`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  protected mapsUrl(marker: MapMarker): string {
    return googleMapsUrl(marker);
  }
}
