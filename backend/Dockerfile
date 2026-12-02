FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY pyproject.toml ./
COPY app ./app
COPY scripts ./scripts

RUN pip install --no-cache-dir -i https://pypi.tuna.tsinghua.edu.cn/simple .

RUN mkdir -p /app/storage

EXPOSE 8610

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8610", "--workers", "2"]
