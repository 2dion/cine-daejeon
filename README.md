# Cine Daejeon (씨네 대전)

대전 지역의 영화관 상영 시간표를 한눈에 볼 수 있는 웹 애플리케이션입니다. 영화진흥위원회(KOBIS)의 데이터를 매일 크롤링하여 대전 내 모든 영화관의 상영 정보를 제공합니다.

## ✨ 주요 기능
- **영화 상영 시간표 조회**: 대전광역시 내 각 영화관별 상영 영화 및 시간표 확인
- **자동 크롤링 및 동기화**: 매일 정해진 시간에 KOBIS 데이터를 자동으로 크롤링하여 최신 상태 유지
- **포스터 이미지 수집**: TMDB, KOBIS, KMDB API 등을 활용하여 영화 포스터 이미지 자동 수집 및 로컬 서빙
- **지도 연동**: 영화관 위치 기반 서비스 (Frontend - Leaflet 연동)
- **속도 제한 (Rate Limiting)**: API 남용 방지를 위한 제한 적용 (SlowAPI)

## 🛠 기술 스택
### Backend
- **Framework**: FastAPI (Python)
- **Database**: PostgreSQL
- **Crawler**: BeautifulSoup4, Playwright, Requests
- **Scheduler**: Schedule 라이브러리를 통한 배치 작업
- **Others**: psycopg2, uvicorn, slowapi

### Frontend
- **Framework**: React 19 + Vite
- **Map**: Leaflet, React-Leaflet
- **Styling**: Vanilla CSS

### Infrastructure
- **Container**: Docker, Docker Compose

## ⚙️ 환경 변수 설정
프로젝트 루트 디렉토리에 `.env` 파일을 생성하고 다음 환경 변수를 설정해야 합니다.

```env
POSTGRES_USER=your_db_user
POSTGRES_PASSWORD=your_db_password
POSTGRES_DB=your_db_name

TMDB_API_KEY=your_tmdb_api_key
KOBIS_API_KEY=your_kobis_api_key
KMDB_API_KEY=your_kmdb_api_key
YOUTUBE_API_KEY=your_youtube_api_key
```

## 🚀 시스템 아키텍처 및 배포 환경

본 서비스는 프론트엔드와 백엔드가 분리된(Decoupled) 구조로 운영되며, 서비스 환경에 맞게 다음과 같이 배포됩니다.

- **Frontend (Cloudflare Workers)**: React + Vite 기반의 정적 웹사이트는 Cloudflare Workers(정적 자산)에 배포되어 `https://cine-daejeon.2dion.com`으로 제공됩니다. 설정은 `frontend/wrangler.jsonc`에 있고, 포스터 이미지처럼 상대경로(`/static/*`, `/api/*`)로 오는 요청은 `frontend/worker/index.js`가 백엔드로 넘겨 줍니다. `main` 브랜치에 push하면 Workers Builds가 `frontend/`를 빌드(`npm run build`)하고 배포(`npx wrangler deploy`)합니다.
- **Backend & Database (Linux Server)**: FastAPI 기반의 백엔드 시스템, 자동 크롤러, 그리고 PostgreSQL 데이터베이스는 외부 리눅스 서버에서 Docker Compose를 통해 실행됩니다. API는 Cloudflare Tunnel을 통해 `https://api.2dion.com`으로 공개되며, 서버에 외부로 열린 포트는 없습니다.

**💡 운영 및 데이터 동기화 흐름**
1. 리눅스 서버의 백그라운드 크롤러가 매일 정해진 시간에 KOBIS 데이터를 수집해 DB를 최신화합니다.
2. 프론트엔드는 정적 파일이므로 다시 빌드할 필요가 없습니다. 브라우저가 API(`api.2dion.com`)를 직접 호출해 최신 데이터를 가져옵니다.
3. API 응답은 `Cache-Control`(s-maxage=600)에 따라 캐시되므로, 크롤링 후 최대 10분 안에 새 상영 정보가 노출됩니다.

**🔒 API 접근 제한**
API는 공식 웹사이트(`cine-daejeon.2dion.com`, 기존 `cine-daejeon.vercel.app`)에서 온 요청만 허용합니다. 사이트 주소를 바꾸면 `api.py`의 `ALLOWED_SITE_ORIGIN`도 함께 수정해야 합니다.

## 📂 프로젝트 구조

```text
cine-daejeon/
├── api.py                  # FastAPI 애플리케이션 메인 엔트리포인트
├── crawler.py              # KOBIS 영화 정보 크롤링 로직
├── scheduler.py            # 크롤러 정기 실행 스케줄러
├── api_client.py           # 외부 API 연동 클라이언트 (포스터 등 수집)
├── db.py                   # 데이터베이스 연결 및 쿼리 관리
├── Dockerfile              # 백엔드/크롤러 컨테이너 빌드 파일
├── docker-compose.yml      # 전체 서비스 오케스트레이션 구성
├── init_db.sql             # 데이터베이스 초기 스키마
├── requirements.txt        # Python 의존성 목록
└── frontend/               # React + Vite 프론트엔드 디렉토리
```

## 📝 API 엔드포인트 목록

프론트엔드와 연동하기 위해 제공되는 주요 REST API 엔드포인트입니다.

- `GET /api/movies` : 특정 날짜(`date`)의 대전 지역 상영작 목록 및 시간표 조회 (독립영화, 특별관 필터링 지원)
- `GET /api/movies/all` : 현재 데이터베이스에 등록된 전체 영화 메타데이터 목록 조회
- `GET /api/theaters` : 대전 지역 내의 전체 상영관(영화관) 지점 목록 조회
- `GET /api/theaters/{theater_id}/schedules` : 특정 상영관 지점의 개별 영화 상영 시간표 조회
- `GET /api/movies/{movie_id}/schedules` : 특정 영화가 상영되는 전체 상영관 및 시간표 조회

## 📜 라이선스 및 데이터 출처

- **소스 코드**: 본 프로젝트의 소스 코드는 [MIT License](LICENSE)를 따릅니다. 누구나 자유롭게 코드 열람, 수정, 배포 및 상업적 이용이 가능합니다.
- **데이터 활용**: 제공되는 영화 상영 정보 및 포스터 이미지는 공공데이터 및 외부 API를 활용합니다. 수집된 데이터의 상업적 이용 여부 및 저작권은 각 제공처의 정책을 따릅니다.
  - [영화진흥위원회(KOBIS)](https://www.kobis.or.kr)
  - [한국영화데이터베이스(KMDB)](https://www.kmdb.or.kr)
  - [TMDB(The Movie Database)](https://www.themoviedb.org)
  - [YouTube](https://www.youtube.com) (예고편 영상 재생 가능 여부 검증 및 플레이어 임베드)
