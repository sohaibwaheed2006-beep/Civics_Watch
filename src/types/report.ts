export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'reopened';

/** Several statuses that count as one stage on dashboards and in filters. */
export type StatusGroup = 'open' | 'waiting' | 'working' | 'to_start';

export type StatusFilter = ReportStatus | StatusGroup | 'all';

export type ReportPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ReportCategory =
  | 'road_damage'
  | 'streetlight'
  | 'garbage_waste'
  | 'water_leak'
  | 'drainage'
  | 'public_property'
  | 'other';

export interface ReportAttachment {
  id: string;
  url: string;
  filename: string;
  fileType: string;
  size: number;
  uploadedAt: string;
}

export interface StatusHistoryItem {
  id: string;
  fromStatus?: ReportStatus;
  toStatus: ReportStatus;
  changedById: string;
  note?: string;
  timestamp: string;
}

export interface Report {
  id: string;
  title: string;
  description: string;
  category: ReportCategory;
  status: ReportStatus;
  priority: ReportPriority;
  latitude: number;
  longitude: number;
  address?: string;
  /** Filled on the detail page; lists carry coverPhotoUrl instead. */
  photos: ReportAttachment[];
  coverPhotoUrl?: string | null;
  photoCount?: number;
  citizenId: string;
  citizenName: string;
  citizenEmail: string;
  departmentId?: string;
  departmentName?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  upvotesCount: number;
  hasUpvoted?: boolean;
  createdAt: string;
  updatedAt: string;
  deadline?: string;
  resolvedAt?: string;
  resolutionNote?: string;
  resolutionEvidenceUrl?: string;
  duplicateCandidateId?: string;
  // Automatic checks, when the backend ran them
  aiCategory?: string;
  aiConfidence?: number;
  aiTitleSuggested?: string;
  aiDescriptionSuggested?: string;
  aiPrioritySuggested?: string;
  duplicateScore?: number;
  duplicateOfReportId?: number;
  incidentClusterId?: number;
  resolutionPhotoMatchScore?: number;
  resolutionFlaggedForReview?: boolean;
  resolutionReviewReason?: string;
}

export interface CreateReportPayload {
  title: string;
  description: string;
  category: ReportCategory;
  latitude: number;
  longitude: number;
  address?: string;
  photos?: File[];
}

export interface UpdateReportStatusPayload {
  status: ReportStatus;
  note?: string;
  resolutionEvidenceUrl?: string;
}

export interface AssignReportPayload {
  workerId: string;
  departmentId?: string;
  priority?: ReportPriority;
  deadline?: string;
  note?: string;
}

export interface ReportFilterParams {
  search?: string;
  status?: StatusFilter;
  category?: ReportCategory | 'all';
  priority?: ReportPriority | 'all';
  departmentId?: string | 'all';
  citizenId?: string;
  assignedWorkerId?: string;
  /** Only reports no worker has been given. */
  unassigned?: boolean;
  /** Only open reports past their deadline. */
  overdue?: boolean;
  page?: number;
  limit?: number;
  /** `urgency`: open first, nearest deadline first, then priority. */
  sortBy?: 'urgency' | 'createdAt' | 'priority' | 'status';
  sortOrder?: 'asc' | 'desc';
}
