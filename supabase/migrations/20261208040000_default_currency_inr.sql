-- Set INR as the default currency for new products and plans.
alter table public.products
  alter column currency set default 'INR';

alter table public.plans
  alter column currency set default 'INR';
