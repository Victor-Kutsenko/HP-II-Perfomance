FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py schedule_service.py checklist_service.py checklist_sync.py questions.txt ./
COPY web-assets.zip /tmp/web-assets.zip
RUN python -m zipfile -e /tmp/web-assets.zip /app && rm /tmp/web-assets.zip
EXPOSE 80
CMD ["gunicorn", "--bind", "0.0.0.0:80", "--workers", "1", "--threads", "4", "app:application"]
