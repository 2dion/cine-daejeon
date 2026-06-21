import schedule
import time
import subprocess
import datetime
import os
import sys

def job():
    print(f"[{datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] 크롤러 작업을 시작합니다.", flush=True)
    try:
        # 서브프로세스로 크롤러 실행
        result = subprocess.run(
            ["python", "run_crawler.py"], 
            capture_output=True, 
            text=True
        )
        print("=== 크롤러 실행 결과 ===", flush=True)
        if result.stdout:
            print(result.stdout, flush=True)
        if result.stderr:
            print("에러:", result.stderr, flush=True)
        print("========================", flush=True)
    except Exception as e:
        print(f"크롤러 실행 중 오류 발생: {e}", flush=True)
    print(f"[{datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] 크롤러 작업 완료.", flush=True)

if __name__ == "__main__":
    print(f"[{datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] 스케줄러가 시작되었습니다.", flush=True)
    print("매일 새벽 4시(서버 시간 기준)에 run_crawler.py가 실행됩니다.", flush=True)
    
    # 도커 환경에서 TZ가 Asia/Seoul로 설정되어 있으므로 서버 시간은 한국 시간(KST)입니다.
    schedule.every().day.at("04:00").do(job)
    
    # 즉시 테스트가 필요한 경우 아래 주석을 해제하면 시작 시 1회 실행됩니다.
    # job()

    while True:
        schedule.run_pending()
        time.sleep(60)
