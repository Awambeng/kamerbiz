package cm.kamerbiz.attention;

import java.time.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.attention.enabled", havingValue = "true", matchIfMissing = true)
public class AttentionWorker {
  private final AttentionService service;

  private final int startHour;

  public AttentionWorker(
      AttentionService service, @Value("${app.attention.start-hour:8}") int startHour) {
    if (startHour < 0 || startHour > 23)
      throw new IllegalArgumentException("Attention start hour must be 0–23");
    this.service = service;
    this.startHour = startHour;
  }

  @Scheduled(
      initialDelayString = "${app.attention.initial-delay-ms:60000}",
      fixedDelayString = "${app.attention.delay-ms:900000}")
  public void tick() {
    var now = ZonedDateTime.now(AttentionService.ZONE);
    if (now.getHour() >= startHour) service.generate(now.toLocalDate());
  }
}
