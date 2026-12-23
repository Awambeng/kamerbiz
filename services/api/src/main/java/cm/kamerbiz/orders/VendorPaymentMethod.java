package cm.kamerbiz.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "vendor_payment_method")
public class VendorPaymentMethod {
  @Id private UUID id;

  @Column(name = "business_id", nullable = false)
  private UUID businessId;

  @Column(name = "method_type", nullable = false, length = 24)
  private String methodType;

  @Column(name = "recipient_name", nullable = false, length = 160)
  private String recipientName;

  @Column(name = "payment_number", nullable = false, length = 32)
  private String paymentNumber;

  @Column(nullable = false)
  private boolean enabled;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Column(name = "withdrawal_fee", nullable = false)
  private java.math.BigDecimal withdrawalFee = java.math.BigDecimal.ZERO;

  public java.math.BigDecimal getWithdrawalFee() {
    return withdrawalFee;
  }

  public void setWithdrawalFee(java.math.BigDecimal fee) {
    if (fee == null
        || fee.signum() < 0
        || fee.compareTo(new java.math.BigDecimal("100000")) > 0
        || fee.stripTrailingZeros().scale() > 0)
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid withdrawal charge.");
    withdrawalFee = fee;
  }

  protected VendorPaymentMethod() {}

  public VendorPaymentMethod(
      UUID businessId, String methodType, String recipientName, String paymentNumber) {
    this.id = UUID.randomUUID();
    this.businessId = businessId;
    this.methodType = methodType;
    this.recipientName = recipientName;
    this.paymentNumber = paymentNumber;
    this.enabled = true;
    this.createdAt = Instant.now();
    this.updatedAt = createdAt;
  }

  public void update(String recipientName, String paymentNumber, boolean enabled) {
    this.recipientName = recipientName;
    this.paymentNumber = paymentNumber;
    this.enabled = enabled;
    this.updatedAt = Instant.now();
  }

  public UUID getId() {
    return id;
  }

  public UUID getBusinessId() {
    return businessId;
  }

  public String getMethodType() {
    return methodType;
  }

  public String getRecipientName() {
    return recipientName;
  }

  public String getPaymentNumber() {
    return paymentNumber;
  }

  public boolean isEnabled() {
    return enabled;
  }
}
