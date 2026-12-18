-- Los pedidos sin cobros se pueden eliminar aunque se hayan agregado productos.
alter table public.order_addition_requests
  drop constraint order_addition_requests_order_id_fkey,
  add constraint order_addition_requests_order_id_fkey
    foreign key (order_id) references public.orders(id) on delete cascade;
