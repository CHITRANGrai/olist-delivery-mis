-- Olist delivery MIS. Author: Chitrang.
-- Source: Brazilian E-Commerce Public Dataset by Olist.
-- Late means delivered status, and the customer delivery timestamp is after the estimated delivery timestamp.

SELECT c.customer_state,
       COUNT(*) AS delivered_orders,
       SUM(CASE WHEN o.order_delivered_customer_date > o.order_estimated_delivery_date THEN 1 ELSE 0 END) AS late_orders
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
WHERE o.order_status = 'delivered'
  AND o.order_delivered_customer_date IS NOT NULL
  AND o.order_estimated_delivery_date IS NOT NULL
GROUP BY c.customer_state
ORDER BY delivered_orders DESC;
