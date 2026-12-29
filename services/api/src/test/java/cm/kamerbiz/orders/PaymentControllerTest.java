package cm.kamerbiz.orders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import cm.kamerbiz.orders.PaymentService.PaymentMethodView;
import cm.kamerbiz.orders.PaymentService.PaymentSubmissionView;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = PaymentController.class, properties = {
        "app.security.jwk-set-uri=http://localhost:8081/realms/kamerbiz/protocol/openid-connect/certs",
        "app.security.issuer-uri=http://localhost:8081/realms/kamerbiz",
        "app.security.audience=kamerbiz-api",
        "app.security.allowed-origin=http://localhost:5173"
})
@Import(cm.kamerbiz.platform.SecurityConfiguration.class)
class PaymentControllerTest {
    @Autowired
    private MockMvc mockMvc;
    @MockitoBean
    private PaymentService service;

    @Test
    void bindsPaymentMethodJsonBodyAndReturnsSavedMethod() throws Exception {
        UUID businessId = UUID.randomUUID();
        PaymentMethodView saved = new PaymentMethodView(
                UUID.randomUUID(),
                "MTN_MOMO",
                "Grace Fashion",
                "677000000",
                true,
                new BigDecimal("100"));
        when(service.saveMethod(
                any(Jwt.class),
                eq(businessId),
                eq("MTN_MOMO"),
                eq("Grace Fashion"),
                eq("677000000"),
                eq(true),
                eq(new BigDecimal("100"))))
                .thenReturn(saved);

        mockMvc
                .perform(
                        put("/api/v1/businesses/{businessId}/payment-methods", businessId)
                                .with(jwt())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                                {
                                                  "type": "MTN_MOMO",
                                                  "recipientName": "Grace Fashion",
                                                  "paymentNumber": "677000000",
                                                  "enabled": true,
                                                  "withdrawalFee": 100
                                                }
                                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("MTN_MOMO"))
                .andExpect(jsonPath("$.recipientName").value("Grace Fashion"))
                .andExpect(jsonPath("$.paymentNumber").value("677000000"))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.withdrawalFee").value(100));

        verify(service)
                .saveMethod(
                        any(Jwt.class),
                        eq(businessId),
                        eq("MTN_MOMO"),
                        eq("Grace Fashion"),
                        eq("677000000"),
                        eq(true),
                        eq(new BigDecimal("100")));
    }

    @Test
    void bindsPaymentReviewJsonBodyAndReturnsReviewedSubmission() throws Exception {
        UUID businessId = UUID.randomUUID();
        UUID submissionId = UUID.randomUUID();
        PaymentSubmissionView reviewed = new PaymentSubmissionView(
                submissionId,
                UUID.randomUUID(),
                "KB-12345678",
                1,
                "ORANGE_MONEY",
                "Grace Fashion",
                "699000000",
                new BigDecimal("24000"),
                true,
                "REJECTED",
                "Incorrect amount.",
                Instant.parse("2026-11-29T10:00:00Z"),
                false);
        when(service.review(
                any(Jwt.class),
                eq(businessId),
                eq(submissionId),
                eq("REJECTED"),
                eq("Incorrect amount.")))
                .thenReturn(reviewed);

        mockMvc
                .perform(
                        post(
                                "/api/v1/businesses/{businessId}/payments/{submissionId}/review",
                                businessId,
                                submissionId)
                                .with(jwt())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                                {
                                                  "decision": "REJECTED",
                                                  "reason": "Incorrect amount."
                                                }
                                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("Incorrect amount."))
                .andExpect(jsonPath("$.orderReference").value("KB-12345678"));

        verify(service)
                .review(
                        any(Jwt.class),
                        eq(businessId),
                        eq(submissionId),
                        eq("REJECTED"),
                        eq("Incorrect amount."));
    }

    @Test
    void publicPaymentRequiresANonemptyScreenshot() throws Exception {
        String path = "/api/v1/public/orders/track/synthetic/payments";
        String method = UUID.randomUUID().toString();
        mockMvc
                .perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                                .param("paymentMethodId", method))
                .andExpect(status().isBadRequest());
        mockMvc
                .perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                                .file(
                                        new org.springframework.mock.web.MockMultipartFile(
                                                "evidence", "empty.png", "image/png", new byte[0]))
                                .param("paymentMethodId", method))
                .andExpect(status().isBadRequest());
        org.mockito.Mockito.verifyNoInteractions(service);
        mockMvc
                .perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart(path)
                                .file(
                                        new org.springframework.mock.web.MockMultipartFile(
                                                "evidence", "synthetic.png", "image/png", new byte[] { 1 }))
                                .param("paymentMethodId", method))
                .andExpect(status().isOk());
        verify(service)
                .submit(
                        eq("synthetic"),
                        eq(UUID.fromString(method)),
                        any(org.springframework.web.multipart.MultipartFile.class));
    }
}
