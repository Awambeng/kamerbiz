FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS build
WORKDIR /src
COPY services/api/pom.xml .
COPY services/api/src/main src/main
RUN mvn -B --no-transfer-progress -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre@sha256:29a28010cbba870b62ada5c495c258393aef8476c9ba886059de4901024bbd6b
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
# The base image's Go-based entrypoint helper is unused by our Java entrypoint.
RUN rm /usr/bin/pebble
WORKDIR /app
COPY --from=build /src/target/kamerbiz-api-*.jar ./api.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-XX:MaxRAMPercentage=65","-jar","/app/api.jar"]
