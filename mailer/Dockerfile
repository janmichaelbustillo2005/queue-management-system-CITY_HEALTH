FROM php:8.3-cli-alpine
RUN apk add --no-cache $PHPIZE_DEPS openssl-dev \
    && docker-php-ext-install openssl
WORKDIR /srv/mailer
COPY PHPMAILER/ /opt/phpmailer/
COPY mailer/public/ public/
COPY mailer/src/ src/
COPY mailer/assets/ assets/
ENV MAILER_PHPMailer_PATH=/opt/phpmailer
EXPOSE 4187
CMD ["php", "-S", "0.0.0.0:4187", "-t", "public", "public/index.php"]
