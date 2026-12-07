package cm.kamerbiz.orders;

import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class OrderReservationExpiry {
  private static final Logger LOGGER = LoggerFactory.getLogger(OrderReservationExpiry.class);

  private final CustomerOrderRepository orders;
  private final OrderService service;

  OrderReservationExpiry(CustomerOrderRepository orders, OrderService service) {
    this.orders = orders;
    this.service = service;
  }

  @Scheduled(fixedDelay = 10000)
  void releaseUnpaidStock() {
    Instant cutoff = Instant.now();
    for (UUID id : orders.findExpiredReservationIds(cutoff)) {
      try {
        service.expireReservation(id, cutoff);
      } catch (RuntimeException exception) {
        LOGGER.warn("Could not expire checkout {}", id, exception);
      }
    }
  }
}
