-- Restrict execution of an internal trigger function.
-- Trigger invocation remains available through its existing table triggers.
revoke all on function private.capture_access_control_activity() from public;
revoke all on function private.capture_access_control_activity() from anon;
revoke all on function private.capture_access_control_activity() from authenticated;
