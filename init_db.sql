--
-- PostgreSQL database dump
--

\restrict g8YhC3CReq5MVNA5KRYRQc4C7Kclzg1bHvPVn16DcIt8shbcbwxOsg1E6pam921

-- Dumped from database version 16.13
-- Dumped by pg_dump version 16.13

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE ONLY public.schedules DROP CONSTRAINT schedules_theater_id_fkey;
ALTER TABLE ONLY public.schedules DROP CONSTRAINT schedules_movie_id_fkey;
ALTER TABLE ONLY public.theaters DROP CONSTRAINT unique_theater_name;
ALTER TABLE ONLY public.schedules DROP CONSTRAINT unique_schedule_times;
ALTER TABLE ONLY public.theaters DROP CONSTRAINT theaters_pkey;
ALTER TABLE ONLY public.schedules DROP CONSTRAINT schedules_pkey;
ALTER TABLE ONLY public.movies DROP CONSTRAINT movies_pkey;
ALTER TABLE public.theaters ALTER COLUMN id DROP DEFAULT;
ALTER TABLE public.schedules ALTER COLUMN id DROP DEFAULT;
DROP SEQUENCE public.theaters_id_seq;
DROP TABLE public.theaters;
DROP SEQUENCE public.schedules_id_seq;
DROP TABLE public.schedules;
DROP TABLE public.movies;
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: movies; Type: TABLE; Schema: public; Owner: cinema_user
--

CREATE TABLE public.movies (
    id character varying(20) NOT NULL,
    title character varying(255) NOT NULL,
    rating character varying(50),
    runtime integer,
    is_indie boolean DEFAULT false,
    poster_url text,
    created_at timestamp with time zone DEFAULT now(),
    genre character varying(100),
    release_date date,
    synopsis text,
    director character varying(255),
    actors text,
    trailer_url text,
    special_formats character varying[],
    rerelease_date date
);



--
-- Name: schedules; Type: TABLE; Schema: public; Owner: cinema_user
--

CREATE TABLE public.schedules (
    id integer NOT NULL,
    movie_id character varying(20),
    theater_id integer,
    screen_name character varying(50),
    start_at timestamp with time zone NOT NULL,
    end_at timestamp with time zone,
    is_dubbed boolean DEFAULT false,
    format_tags character varying[],
    updated_at timestamp with time zone DEFAULT now()
);



--
-- Name: schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: cinema_user
--

CREATE SEQUENCE public.schedules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;



--
-- Name: schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: cinema_user
--

ALTER SEQUENCE public.schedules_id_seq OWNED BY public.schedules.id;


--
-- Name: theaters; Type: TABLE; Schema: public; Owner: cinema_user
--

CREATE TABLE public.theaters (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    brand character varying(50),
    address text,
    lat numeric(10,8),
    lng numeric(11,8),
    parking_info text,
    created_at timestamp with time zone DEFAULT now(),
    district character varying(50),
    is_active boolean DEFAULT true,
    booking_url text
);



--
-- Name: theaters_id_seq; Type: SEQUENCE; Schema: public; Owner: cinema_user
--

CREATE SEQUENCE public.theaters_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;



--
-- Name: theaters_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: cinema_user
--

ALTER SEQUENCE public.theaters_id_seq OWNED BY public.theaters.id;


--
-- Name: schedules id; Type: DEFAULT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.schedules ALTER COLUMN id SET DEFAULT nextval('public.schedules_id_seq'::regclass);


--
-- Name: theaters id; Type: DEFAULT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.theaters ALTER COLUMN id SET DEFAULT nextval('public.theaters_id_seq'::regclass);


--
-- Name: movies movies_pkey; Type: CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.movies
    ADD CONSTRAINT movies_pkey PRIMARY KEY (id);


--
-- Name: schedules schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_pkey PRIMARY KEY (id);


--
-- Name: theaters theaters_pkey; Type: CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.theaters
    ADD CONSTRAINT theaters_pkey PRIMARY KEY (id);


--
-- Name: schedules unique_schedule_times; Type: CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT unique_schedule_times UNIQUE (movie_id, theater_id, screen_name, start_at);


--
-- Name: theaters unique_theater_name; Type: CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.theaters
    ADD CONSTRAINT unique_theater_name UNIQUE (name);


--
-- Name: schedules schedules_movie_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_movie_id_fkey FOREIGN KEY (movie_id) REFERENCES public.movies(id) ON DELETE CASCADE;


--
-- Name: schedules schedules_theater_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: cinema_user
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_theater_id_fkey FOREIGN KEY (theater_id) REFERENCES public.theaters(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict g8YhC3CReq5MVNA5KRYRQc4C7Kclzg1bHvPVn16DcIt8shbcbwxOsg1E6pam921

--
-- PostgreSQL database dump
--

\restrict f8rVylK8Utic0bvmBkZCwid8EnMUlbP4L0TkFltzRTpW1OCIZNd6kVE8eHyPetq

-- Dumped from database version 16.13
-- Dumped by pg_dump version 16.13

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: theaters; Type: TABLE DATA; Schema: public; Owner: cinema_user
--

COPY public.theaters (id, name, brand, address, lat, lng, parking_info, created_at, district, is_active, booking_url) FROM stdin;
1	씨네인디U	독립	대전광역시 중구 계백로 1712	36.32106250	127.40981250	기독교연합봉사회관 주차장 입장 기준 3시간 무료 주차. 주차장 출입구는 서대전 공원과 기독교연합봉사회관 사잇길에 위치.	2026-04-13 18:06:14.226361+09	중구	t	https://www.dtryx.com/cinema/main.do?cgid=FE8EF4D2-F22D-4802-A39A-D58F23A29C1E&BrandCd=etc&CinemaCd=000098
2	소소아트시네마	독립	대전광역시 대덕구 한남로 61 3층	36.35131250	127.42143750	한남대 평생교육원 주차장 유료	2026-04-13 18:06:14.226361+09	대덕구	t	https://www.tinyticket.net/event-manager/EMnWaoj5QMZK
3	대전아트시네마	독립	대전광역시 동구 중앙로 192-1	36.33018750	127.43043750	주차장 없음(대중교통 권장). 인근 유료 이용: 복합주차빌딩(저렴), 대전역, 중앙시장(비쌈) / 도보 5~10분	2026-04-13 18:06:14.226361+09	동구	t	https://www.tinyticket.net/event-manager/EMZntsyS5135
4	CGV 대전	CGV	대전광역시 중구 계백로 1700 세이백화점 6층	36.32093750	127.40843750	세이백화점 신관(3-4F, 만차 시 2F) 주차 시 영화 관람객 무료 / 운영: 첫 영화 30분 전~종영 시	2026-04-13 18:06:14.226361+09	중구	t	https://cgv.co.kr/cnm/bzplcCgv/0007001
5	CGV 대전터미널	CGV	대전광역시 동구 동서대로1695번길 30	36.35118750	127.43756250	복합터미널 동/서관 주차(1편 3.5시간/2편 5시간 1,000원), 티켓 바코드 정산(카드 전용)	2026-04-13 18:06:14.226361+09	동구	t	https://cgv.co.kr/cnm/bzplcCgv/0127001
6	CGV 대전가수원	CGV	대전광역시 서구 도안동로 11번길 45	36.30531250	127.35056250	지하 1~2층 주차(3시간 무료), 5층 셀프정산PC 필수 등록 / 초과 시 15분당 500원(카드 전용)	2026-04-13 18:06:14.226361+09	서구	t	https://cgv.co.kr/cnm/bzplcCgv/0286001
7	CGV 대전가오	CGV	대전광역시 동구 은어송로 72	36.30693750	127.45806250	지상 4~7층 주차(티켓 바코드 인증 시 3시간 30분 무료), 초과 시 10분당 1,000원(카드전용)	2026-04-13 18:06:14.226361+09	동구	t	https://cgv.co.kr/cnm/bzplcCgv/0154001
11	[휴업]메가박스 대전	메가박스	대전광역시 서구 문정로 77	36.34718750	127.38793750	NaN	2026-04-13 18:06:14.226361+09	서구	f	https://megabox.co.kr/theater?brchNo=3021
12	메가박스 대전신세계아트앤사이언스	메가박스	대전광역시 유성구 엑스포로 1	36.37518750	127.38243750	백화점 주차장(3시간 무료/정산기 인증), 백화점 영업 외 시간: C게이트 입차 → 지하 2~3층 D20구역 이용	2026-04-13 18:06:14.226361+09	유성구	t	https://megabox.co.kr/theater?brchNo=0028
10	메가박스 대전유성	메가박스	대전광역시 유성구 계룡로 132번길 10 도안센트럴프라자 5층	36.35218750	127.34468750	건물 지하 주차(3시간 무료), 5층 매표소 티켓 인증 필수, 초과 시 30분당 3,000원	2026-04-13 18:06:14.226361+09	유성구	t	https://megabox.co.kr/theater?brchNo=0009
9	CGV 유성노은	CGV	대전광역시 유성구 노은로 144	36.37243750	127.31856250	건물 지하(3.5시간 무료/매표 등록), 노은역 환승주차장(3.5시간 2천원 할인권/현금·이체만 가능)	2026-04-13 18:06:14.226361+09	유성구	t	https://cgv.co.kr/cnm/bzplcCgv/0206001
8	CGV 대전탄방	CGV	대전광역시 서구 문정로 85	36.34706250	127.38881250	4시간 무료(7층·5층 PC 등록 필수), 미등록 시 유료, 타 매장 합산 1회 가능, 2편 이상 관람 시 직원 문의	2026-04-13 18:06:14.226361+09	서구	t	https://cgv.co.kr/cnm/bzplcCgv/0202001
13	메가박스 대전중앙로	메가박스	대전광역시 중구 중앙로 126	36.32768750	127.42406250	지하 1~2층(3시간 무료/4층 매표소 등록), 중앙로122번길 진입, 초과 시 10분당 500원(카드 전용/현금·삼페 불가)	2026-04-13 18:06:14.226361+09	중구	t	https://megabox.co.kr/theater?brchNo=3011
14	메가박스 대전현대아울렛	메가박스	대전광역시 유성구 테크노중앙로 123	36.42393750	127.39868750	평일 무료, 주말·공휴일 3시간 무료(정산기 인증), 아울렛 영업 외 시간은 북문 입차(GATE 8 이용), 초과 10분당 1천원	2026-04-13 18:06:14.226361+09	유성구	t	https://megabox.co.kr/theater?brchNo=0017
16	롯데시네마 대전센트럴	롯데시네마	대전광역시 서구 대덕대로 216	36.35193750	127.37956250	지하 2~6층 주차(3시간 무료), 6층 매점에서 직원 인증 필수, 초과 시 30분당 2,000원	2026-04-13 18:06:14.226361+09	서구	t	https://www.lottecinema.co.kr/NLCHS/Cinema/Detail?divisionCode=1&detailDivisionCode=3&cinemaID=4008
15	롯데시네마 대전(백화점)	롯데시네마	대전광역시 서구 계룡로 598 롯데백화점대전점 10F	36.34043750	127.38956250	지하 3~5층 주차(3시간 무료/사전정산기 인증), 초과 10분당 1천원(카드전용), 별관/여성전용은 유료	2026-04-13 18:06:14.226361+09	서구	t	https://www.lottecinema.co.kr/NLCHS/Cinema/Detail?divisionCode=1&detailDivisionCode=3&cinemaID=4002
17	롯데시네마 대전관저	롯데시네마	대전광역시 서구 봉우로8번길 23	36.30231250	127.33381250	건물 지하 1~2층 주차(입차 기준 4시간 무료), 5층 엘리베이터 이용, 공간 협소로 대중교통 권장	2026-04-13 18:06:14.226361+09	서구	t	https://www.lottecinema.co.kr/NLCHS/Cinema/Detail?divisionCode=1&detailDivisionCode=3&cinemaID=4009
18	별빛영화마을 대전자동차극장	자동차극장	대전광역시 서구 오동 181-1	36.23168700	127.31756300	1관: 60대, 2관: 60대	2026-04-14 15:16:05.240644+09	서구	t	https://www.expocinema.co.kr/
\.


--
-- Name: theaters_id_seq; Type: SEQUENCE SET; Schema: public; Owner: cinema_user
--

SELECT pg_catalog.setval('public.theaters_id_seq', 120, true);


--
-- PostgreSQL database dump complete
--

\unrestrict f8rVylK8Utic0bvmBkZCwid8EnMUlbP4L0TkFltzRTpW1OCIZNd6kVE8eHyPetq

