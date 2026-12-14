# Commerce workload measurements

The 8 December run below is historical. The [14 December regression report](regression-2026-12-14.md#performance-and-recovery-measurements) records the current Spring Boot 4.2 / Java 21 CI measurements and recovery rehearsal. Different hosts and network paths prevent direct capacity comparisons.

A local run on 8 December 2026 completed 32 attributed purchases in 8.122 seconds, or 3.940 checkout-to-completion journeys per second. Four clients each ran eight consecutive journeys against one synthetic vendor with 24 catalogue entries. Every client purchased the same product. All 32 orders reached completion, the product lost exactly 32 units, and the resulting 32 commissions totalled 8,000 FCFA payable.

| Operation                                              | Interface | Samples | Median (ms) | p95 (ms) | Maximum (ms) |
| ------------------------------------------------------ | --------- | ------: | ----------: | -------: | -----------: |
| Browse storefront                                      | HTTP      |      32 |       63.32 |   114.07 |       119.25 |
| Search agent offers                                    | Service   |      32 |       52.28 |    77.07 |        89.67 |
| Record referral click                                  | HTTP      |      32 |       67.11 |   133.70 |       168.28 |
| Checkout, decrement inventory and attribute commission | HTTP      |      32 |      118.38 |   575.65 |       637.56 |
| Upload payment evidence                                | HTTP      |      32 |      190.22 | 1,167.42 |     1,218.24 |
| Vendor verifies payment                                | Service   |      32 |       89.81 |   153.08 |       153.38 |
| Vendor marks ready for pickup                          | Service   |      32 |       64.39 |    95.16 |        97.68 |
| Complete pickup and update commission                  | Service   |      32 |       66.08 |    98.44 |       131.54 |
| Fetch vendor sales report                              | Service   |      32 |       62.57 |    73.49 |        78.45 |
| Fetch agent dashboard metrics                          | Service   |      32 |       52.97 |    62.66 |        62.90 |

## Environment and interpretation

The API ran in an embedded Tomcat test process using Java 21.0.3 and Spring Boot 3.5.16. PostgreSQL 17.12 and MinIO ran in Docker on the same AMD Ryzen 7 PRO 7730U host with 30 GiB of RAM. Local port relays carried database and storage traffic. Other development and testing processes shared the host. Each shopper uploaded the same 185,081-byte synthetic JPEG. Timing includes the first request to each route except storefront browsing, which received one warm-up request. The checkout requests used unique retry keys. Duplicate receipt indicators, queue pagination and integrity checks passed after the run.

HTTP rows include application routing and response processing. Service rows invoke application services with local synthetic identities, tenant authorization and real database transactions. External identity login, browser rendering, TLS, mobile network latency and the production proxy are outside the measured path. The highest p95 came from the receipt upload, which decodes the image and writes it to object storage before updating the database. The dataset and duration support a regression smoke test. Capacity planning and memory-leak detection require a longer run at representative catalogue and order volumes.

## Repeat the workload

Start the isolated test stack and reserve a disposable database and private object bucket. The benchmark persists its synthetic financial history. Use the isolated stack's documented database credentials and configure the appropriate forwarded ports on the test host.

```bash
bash infra/test/stack.sh up -d postgres minio minio-init
docker exec kamerbiz-pilot-test-postgres createdb -U kamerbiz commerce_workload
docker exec kamerbiz-pilot-test-minio-1 sh -c 'mc alias set test-local http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null && mc mb --ignore-existing test-local/commerce-workload-evidence'
DB_URL=jdbc:postgresql://127.0.0.1:25434/commerce_workload \
  S3_ENDPOINT=http://127.0.0.1:29000 \
  PAYMENT_EVIDENCE_BUCKET=commerce-workload-evidence \
  mvn -f services/api/pom.xml -Dtest=CommerceWorkloadIT test
```

The measured run used database port 35434 and S3 port 39000 via local relays. A subsequent run can reuse the dedicated database and bucket. Run with a fresh database to reproduce the small initial dataset. Each invocation creates an independent vendor and agent. Maven prints the per-operation statistics on lines beginning with `KAMERBIZ_LOAD`.
