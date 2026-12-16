
export interface ApiResponse<T> {
  data: T;
  message?: string;
  success?: boolean;
}

export interface Pagination {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
