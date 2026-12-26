export type ReviewStatus = 'published' | 'pending' | 'flagged' | 'removed';

export interface OwnerReply {
  message: string;
  createdAt: string;
}

export interface Review {
  id: string;
  libraryId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  helpfulCount: number;
  status: ReviewStatus;
  ownerReply?: OwnerReply;
}

export interface RatingBreakdown {
  stars: number;
  count: number;
  percent: number;
}

export interface RatingSummary {
  average: number;
  total: number;
  breakdown: RatingBreakdown[];
}

export type ReviewSort = 'newest' | 'highest' | 'lowest' | 'helpful';

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  city: string;
  rating: number;
  quote: string;
}
