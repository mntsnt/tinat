FROM node:22.23.4-bookworm-slim AS builder

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build

FROM node:22.23.4-bookworm-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV R_EXPORT_PYTHON=/opt/venv/bin/python

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv \
    && python3 -m venv /opt/venv \
    && rm -rf /var/lib/apt/lists/*

COPY requirements-r-export.txt ./
RUN /opt/venv/bin/python -m pip install --no-cache-dir -r requirements-r-export.txt \
    && /opt/venv/bin/python -c "import numpy, pandas, pyreadstat, rdata"

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/scripts/write_rds.py ./scripts/write_rds.py
COPY --from=builder --chown=node:node /app/scripts/write_spss.py ./scripts/write_spss.py
RUN chown -R node:node /app/.next

USER node
EXPOSE 3000
CMD ["node", "server.js"]
