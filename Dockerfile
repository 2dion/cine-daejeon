FROM python:3.11-slim

WORKDIR /app

# 시스템 패키지 설치 (시간대 설정 및 필요한 의존성)
RUN apt-get update && apt-get install -y tzdata && \
    ln -snf /usr/share/zoneinfo/Asia/Seoul /etc/localtime && echo "Asia/Seoul" > /etc/timezone && \
    rm -rf /var/lib/apt/lists/*

# 파이썬 패키지 설치
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 소스코드 복사
COPY . .

# 권한 설정 및 비루트(non-root) 사용자 추가
RUN useradd -m appuser && chown -R appuser:appuser /app
USER appuser

# 포트 개방
EXPOSE 8000

# 서버 실행
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
