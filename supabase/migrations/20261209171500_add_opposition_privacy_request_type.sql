alter table public.privacy_requests
  drop constraint if exists privacy_requests_request_type_check;

alter table public.privacy_requests
  add constraint privacy_requests_request_type_check
  check (request_type in (
    'access',
    'rectification',
    'opposition',
    'deletion',
    'communications_unsubscribe'
  ));