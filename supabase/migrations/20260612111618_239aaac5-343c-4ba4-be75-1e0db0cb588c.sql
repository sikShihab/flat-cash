
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_flat_manager(UUID, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_flat_member(UUID, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.redeem_flat_invite(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_flat_manager(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_flat_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_flat_invite(TEXT, TEXT) TO authenticated;
