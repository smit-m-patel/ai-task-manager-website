# Stage 1: Build dependencies
FROM python:3.11-slim AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends gcc python3-dev

COPY requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt

# Stage 2: Run image
FROM python:3.11-slim

WORKDIR /app

# Create a non-root user and group
RUN groupadd -r worker && useradd -no-log-init -r -g worker worker

# Copy installed dependencies from builder
COPY --from=builder /root/.local /home/worker/.local
COPY worker.py .

# Update path to include user local bin
ENV PATH=/home/worker/.local/bin:$PATH
ENV PYTHONUNBUFFERED=1

# Change ownership to the non-root user
RUN chown -R worker:worker /app /home/worker

USER worker

CMD ["python", "worker.py"]
