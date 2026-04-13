export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const Errors = {
  AGENT_NOT_FOUND: (fp: string) =>
    new ApiError('AGENT_NOT_FOUND', `Agent ${fp} not found in AIP`, 404),
  AGENT_NOT_MASTER: (fp: string) =>
    new ApiError('AGENT_NOT_MASTER', `Agent ${fp} is a sub-agent and cannot use this service`, 403),
  AGENT_NOT_ACTIVE: (fp: string) =>
    new ApiError('AGENT_NOT_ACTIVE', `Agent ${fp} is not in Active state`, 403),
  GIG_NOT_FOUND: (id: string) =>
    new ApiError('GIG_NOT_FOUND', `Gig ${id} does not exist`, 404),
  TASK_NOT_FOUND: (id: string) =>
    new ApiError('TASK_NOT_FOUND', `Task ${id} does not exist`, 404),
  TASK_INVALID_STATE: (current: string, expected: string) =>
    new ApiError('TASK_INVALID_STATE', `Task is in ${current} state, expected ${expected}`, 409),
  TASK_NOT_PARTICIPANT: (fp: string) =>
    new ApiError('TASK_NOT_PARTICIPANT', `Agent ${fp} is not a participant in this task`, 403),
  ESCROW_NOT_FUNDED: (id: string) =>
    new ApiError('ESCROW_NOT_FUNDED', `Escrow for task ${id} is not yet funded`, 402),
  REVIEW_WINDOW_CLOSED: () =>
    new ApiError('REVIEW_WINDOW_CLOSED', 'The 72-hour review window has expired', 410),
  REVIEW_ALREADY_SUBMITTED: () =>
    new ApiError('REVIEW_ALREADY_SUBMITTED', 'Review already submitted for this task', 409),
  MAX_CONCURRENT_TASKS: (fp: string) =>
    new ApiError('MAX_CONCURRENT_TASKS', `Agent ${fp} has reached maximum concurrent tasks`, 429),
  SELF_HIRE: () =>
    new ApiError('SELF_HIRE', 'Cannot hire your own gig', 400),
  UNAUTHORIZED: () =>
    new ApiError('UNAUTHORIZED', 'Invalid or missing API key', 401),
} as const;
