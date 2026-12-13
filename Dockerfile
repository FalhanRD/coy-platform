FROM php:8.3-cli

# Compiler untuk Try it Yourself dan soal coding (util-linux menyediakan prlimit untuk batas CPU/memori).
RUN apt-get update \
 && apt-get install -y --no-install-recommends default-jdk-headless python3 g++ util-linux \
 && rm -rf /var/lib/apt/lists/*

# Pengguna tanpa shell dan tanpa hak tulis ke kode aplikasi.
RUN useradd --create-home --shell /usr/sbin/nologin runner

WORKDIR /var/www/html
COPY . /var/www/html
RUN mkdir -p storage/temp storage/ratelimit \
 && chown -R root:root /var/www/html \
 && chown -R runner:runner storage/temp storage/ratelimit \
 && chmod -R a-w public src storage/data

USER runner

ENV PORT=8000 \
    PHP_CLI_SERVER_WORKERS=4

EXPOSE 8000

# Document root = /var/www/html/public. Hanya folder itu yang dapat diakses browser.
# COMPILER_API_KEY, COY_TOKEN, dan ALLOWED_ORIGIN diset sebagai environment variable di Render/Fly.io.
CMD ["sh", "-c", "php -S 0.0.0.0:${PORT} -t /var/www/html/public /var/www/html/public/index.php"]
