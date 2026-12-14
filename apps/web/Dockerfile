FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build
WORKDIR /src/apps/web
COPY apps/web/package*.json ./
RUN npm ci
COPY apps/web ./
ARG VITE_KEYCLOAK_URL=/identity
ARG VITE_KEYCLOAK_REALM=kamerbiz
ARG VITE_KEYCLOAK_CLIENT_ID=kamerbiz-web
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
USER root
RUN apk del nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
    && apk --no-cache upgrade \
    && apk add --no-cache --upgrade 'nginx>=1.30.7-r0'
USER 101:101
COPY --from=build /src/apps/web/dist /usr/share/nginx/html
COPY infra/production/web.conf /etc/nginx/conf.d/default.conf
EXPOSE 8443
