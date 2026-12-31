-- VHFresh: quyền gọi hàm. Luôn là file cuối; thêm hàm công khai mới thì thêm tên vào danh sách dưới đây.

/* ---------- Quyền gọi hàm ---------- */

do $$
declare f record;
begin
  -- Postgres mặc định cho mọi người gọi hàm mới: thu hồi hết rồi cấp lại từng nhóm
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and p.proname in (
      'place_order','cancel_order','advance_order','request_return','resolve_return','check_in','spin_wheel','apply_referral','admin_adjust_wallet','save_subscription','update_subscription','cancel_subscription','run_subscription_now',
      'get_catalog','get_mine','update_profile','save_address','delete_address','set_favorite','set_follow','save_voucher','set_flash_reminder','set_price_watch','read_notifications',
      'add_review','rate_shop','reply_review','ask_question','answer_question','add_report','send_message','read_chat','register_shop','decorate_shop','save_product','set_product_hidden',
      'create_voucher','delete_voucher','create_deal','delete_deal','register_flash','unregister_flash','admin_set_shop','admin_review_product','admin_resolve_report',
      'register_push','unregister_push','admin_save_settings','admin_confirm_payment','request_payout','admin_resolve_payout','admin_adjust_shop','block_chat','delete_account'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant execute on function public.get_catalog() to anon; -- khách chưa đăng nhập vẫn xem được hàng
