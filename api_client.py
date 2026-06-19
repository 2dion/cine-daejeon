import urllib.request
import urllib.parse
import json
import time
import os
import ssl
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from utils import simplify_rating
from io import BytesIO
from PIL import Image

load_dotenv()

# API Keys from environment variables
KOBIS_API_KEY = os.getenv("KOBIS_API_KEY")
TMDB_API_KEY = os.getenv("TMDB_API_KEY")

# KOBIS 서버 인증서 오류를 우회하기 위해 KOBIS 전용 컨텍스트 생성
kobis_ssl_context = ssl._create_unverified_context()

def post_json(url, data):
    time.sleep(0.5)  # KOBIS 서버 부하 방지를 위한 0.5초 대기
    encoded_data = urllib.parse.urlencode(data).encode('utf-8')
    req = urllib.request.Request(url, data=encoded_data)
    try:
        with urllib.request.urlopen(req, timeout=10, context=kobis_ssl_context) as response:
            return json.loads(response.read().decode('utf-8'))
    except Exception as e:
        print(f"Error fetching {url}: {e}")
        return {}

def is_youtube_video_valid(video_id):
    api_key = os.getenv("YOUTUBE_API_KEY")
    if not api_key:
        return True
    
    url = f"https://www.googleapis.com/youtube/v3/videos?id={video_id}&part=contentDetails,status&key={api_key}"
    try:
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req, timeout=10) as response:
            data = json.loads(response.read().decode('utf-8'))
            if not data.get("items"):
                return False
            
            item = data["items"][0]
            if not item.get("status", {}).get("embeddable", True):
                return False
                
            region_restriction = item.get("contentDetails", {}).get("regionRestriction", {})
            if region_restriction:
                allowed = region_restriction.get("allowed", [])
                blocked = region_restriction.get("blocked", [])
                if allowed and "KR" not in allowed:
                    return False
                if blocked and "KR" in blocked:
                    return False
            return True
    except Exception as e:
        print(f"YouTube API check failed for {video_id}: {e}")
        return True # Fallback


def fetch_tmdb_info(title, release_date=None, director=None, title_en=None, title_og=None, prdt_year=None):
    info = {
        "synopsis": None,
        "poster_url": None,
        "trailer_url": None
    }
    if not TMDB_API_KEY:
        return info
        
    release_year = prdt_year if prdt_year else (release_date[:4] if release_date and len(release_date) >= 4 else None)
    
    search_url = f"https://api.themoviedb.org/3/search/movie?api_key={TMDB_API_KEY}&language=ko-KR&query={urllib.parse.quote(title)}"
    try:
        req = urllib.request.Request(search_url)
        with urllib.request.urlopen(req, timeout=10) as response:
            data = json.loads(response.read().decode('utf-8'))
            results = data.get("results", [])
            if not results: return info
            
            best_movie = None
            if director:
                kobis_directors = [d.strip().replace(" ", "").lower() for d in director.split(",")]
                matched = False
                for tmdb_movie in results[:20]: # Check up to 20 results (1 page)
                    movie_id = tmdb_movie["id"]
                    credits_url = f"https://api.themoviedb.org/3/movie/{movie_id}/credits?api_key={TMDB_API_KEY}&language=ko-KR"
                    try:
                        c_req = urllib.request.Request(credits_url)
                        with urllib.request.urlopen(c_req, timeout=10) as c_res:
                            c_data = json.loads(c_res.read().decode('utf-8'))
                            tmdb_directors = [crew["name"].replace(" ", "").lower() for crew in c_data.get("crew", []) if crew["job"] == "Director"]
                            
                            for kd in kobis_directors:
                                for td in tmdb_directors:
                                    if kd in td or td in kd:
                                        best_movie = tmdb_movie
                                        matched = True
                                        break
                                if matched: break
                    except Exception as e:
                        pass
                    if matched:
                        break
                
                # If director is provided but no match found, fallback to title or year match
                if not matched:
                    import re
                    def clean_text(t):
                        return re.sub(r'[^a-zA-Z0-9]', '', str(t)).lower()
                    
                    # Exact English/Original Title match
                    for m in results:
                        tmdb_og = clean_text(m.get("original_title", ""))
                        tmdb_title = clean_text(m.get("title", ""))
                        check_og = clean_text(title_og) if title_og else None
                        check_en = clean_text(title_en) if title_en else None
                        
                        if (check_og and (tmdb_og == check_og or tmdb_title == check_og)) or \
                           (check_en and (tmdb_og == check_en or tmdb_title == check_en)):
                            best_movie = m
                            matched = True
                            break

                    if not matched:
                        first_result = results[0]
                        
                        def clean_kor(t):
                            return re.sub(r'[^가-힣a-zA-Z0-9]', '', str(t)).lower()
                        title_match = (clean_kor(first_result.get("title", "")) == clean_kor(title)) or (clean_kor(first_result.get("original_title", "")) == clean_kor(title))
                        year_match = False
                        if release_year and first_result.get("release_date"):
                            year_match = first_result["release_date"].startswith(str(release_year))
                            
                        if title_match or year_match:
                            best_movie = first_result
                        else:
                            return info
            else:
                import re
                def clean_text(t):
                    return re.sub(r'[^a-zA-Z0-9]', '', str(t)).lower()
                
                matched = False
                for m in results:
                    tmdb_og = clean_text(m.get("original_title", ""))
                    tmdb_title = clean_text(m.get("title", ""))
                    check_og = clean_text(title_og) if title_og else None
                    check_en = clean_text(title_en) if title_en else None
                    
                    if (check_og and (tmdb_og == check_og or tmdb_title == check_og)) or \
                       (check_en and (tmdb_og == check_en or tmdb_title == check_en)):
                        best_movie = m
                        matched = True
                        break
                        
                if not matched:
                    best_movie = results[0]

            tmdb_movie = best_movie
            movie_id = tmdb_movie["id"]
                
            if tmdb_movie.get("overview"):
                info["synopsis"] = tmdb_movie["overview"]
            if tmdb_movie.get("poster_path"):
                info["poster_url"] = f"https://image.tmdb.org/t/p/w500{tmdb_movie['poster_path']}"
            
            # Fetch videos
            video_url = f"https://api.themoviedb.org/3/movie/{movie_id}/videos?api_key={TMDB_API_KEY}&language=ko-KR&include_video_language=ko,en"
            v_req = urllib.request.Request(video_url)
            with urllib.request.urlopen(v_req, timeout=10) as v_resp:
                v_data = json.loads(v_resp.read().decode('utf-8'))
                for v in v_data.get("results", []):
                    if v.get("site") == "YouTube" and v.get("type") in ["Trailer", "Teaser"]:
                        vid_key = v.get("key")
                        if is_youtube_video_valid(vid_key):
                            info["trailer_url"] = f"https://www.youtube.com/watch?v={vid_key}"
                            break
    except Exception as e:
        print(f"TMDB Info fetch error for {title}: {e}")
    return info

def fetch_kmdb_info(title, release_date=None, director=None, kobis_code=None, title_en=None, title_og=None, prdt_year=None):
    info = {
        "runtime": None,
        "rating": None,
        "genre": None,
        "release_date": None,
        "poster_url": None,
        "synopsis": None,
        "trailer_url": None,
        "directors": None,
        "actors": None
    }
    key = os.getenv("KMDB_API_KEY")
    if not key:
        print("Warning: KMDB_API_KEY is not set.")
        return info
    
    try:
        search_title = urllib.parse.quote(title)
        url = f"http://api.koreafilm.or.kr/openapi-data2/wisenut/search_api/search_json2.jsp?collection=kmdb_new2&ServiceKey={key}&title={search_title}&detail=Y"
        
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req, timeout=10) as response:
            data = json.loads(response.read().decode('utf-8'))
            results = data.get("Data", [{}])[0].get("Result", [])
            if not results:
                return info
                
            best_movie = results[0]
            matched_by_code = False
            
            # 1. Try to match exact KOBIS code if provided
            if kobis_code:
                for m in results:
                    # Check CommCodes
                    comm_codes = m.get("CommCodes", {}).get("CommCode", [])
                    if any(c.get("CodeNo") == kobis_code for c in comm_codes):
                        best_movie = m
                        matched_by_code = True
                        break
                    
                    # Check Codes
                    codes = m.get("Codes", {}).get("Code", [])
                    if any(c.get("CodeNo") == kobis_code for c in codes):
                        best_movie = m
                        matched_by_code = True
                        break
            
            # 2. Fallback to Exact Title or Director Match
            if not matched_by_code:
                import re
                def clean_text(t):
                    return re.sub(r'[^a-zA-Z0-9가-힣]', '', str(t)).lower()
                
                check_og = clean_text(title_og) if title_og else None
                check_en = clean_text(title_en) if title_en else None
                
                for m in results:
                    kmdb_eng = clean_text(m.get("titleEng", ""))
                    kmdb_org = clean_text(m.get("titleOrg", ""))
                    
                    if (check_og and (kmdb_eng == check_og or kmdb_org == check_og)) or \
                       (check_en and (kmdb_eng == check_en or kmdb_org == check_en)):
                        best_movie = m
                        matched_by_code = True
                        break
                        
                # 3. Fallback to Director Match
                if not matched_by_code and director:
                    kobis_directors = [clean_text(d) for d in director.split(",")]
                    for m in results:
                        kmdb_directors_data = m.get("directors", {}).get("director", [])
                        kmdb_directors = [clean_text(d.get("directorNm")) for d in kmdb_directors_data if d.get("directorNm")]
                        
                        match_found = False
                        for kd in kobis_directors:
                            for kd_kmdb in kmdb_directors:
                                if kd in kd_kmdb or kd_kmdb in kd:
                                    best_movie = m
                                    matched_by_code = True
                                    match_found = True
                                    break
                            if match_found: break
                        if match_found: break

            # 4. Fallback to Year Match
            if not matched_by_code:
                year = prdt_year if prdt_year else (release_date[:4] if release_date and len(release_date) >= 4 else None)
                if year:
                    for m in results:
                        if m.get("prodYear") == str(year) or (m.get("repRlsDate", "").startswith(str(year))):
                            best_movie = m
                            break
                            
            movie = best_movie
            
            info["runtime"] = int(movie.get("runtime")) if movie.get("runtime") else None
            info["rating"] = simplify_rating(movie.get("rating")) if movie.get("rating") else None
            info["genre"] = movie.get("genre")
            
            repRlsDate = movie.get("repRlsDate", "")
            if len(repRlsDate) == 8:
                info["release_date"] = f"{repRlsDate[:4]}-{repRlsDate[4:6]}-{repRlsDate[6:]}"
                
            posters = movie.get("posters", "")
            if posters:
                first_poster = posters.split("|")[0]
                if first_poster:
                    info["poster_url"] = first_poster
                    
            plots = movie.get("plots", {}).get("plot", [])
            if plots and plots[0].get("plotText"):
                info["synopsis"] = plots[0].get("plotText")
                
            vods = movie.get("vods", {}).get("vod", [])
            if vods and vods[0].get("vodUrl"):
                info["trailer_url"] = vods[0].get("vodUrl")
                
            directors_data = movie.get("directors", {}).get("director", [])
            if directors_data:
                directors = [d.get("directorNm") for d in directors_data if d.get("directorNm")]
                if directors:
                    info["directors"] = ", ".join(directors)
                    
            actors_data = movie.get("actors", {}).get("actor", [])
            if actors_data:
                actors = [a.get("actorNm") for a in actors_data if a.get("actorNm")][:4]
                if actors:
                    info["actors"] = ", ".join(actors)
                    
    except Exception as e:
        print(f"KMDB Info fetch error for {title}: {e}")
        
    return info

def fetch_movie_detail(movie_cd, title):
    detail = {
        "kobis_code": movie_cd,
        "runtime": None,
        "rating": None,
        "genre": None,
        "release_date": None,
        "rerelease_date": None,
        "director": None,
        "actors": None,
        "poster_url": None,
        "synopsis": None,
        "is_indie": False,
        "trailer_url": None,
        "title_en": None,
        "title_og": None,
        "prdt_year": None
    }
    
    # 1. OpenAPI
    api_url = f"http://www.kobis.or.kr/kobisopenapi/webservice/rest/movie/searchMovieInfo.json?key={KOBIS_API_KEY}&movieCd={movie_cd}"
    try:
        time.sleep(0.3)
        req = urllib.request.Request(api_url)
        with urllib.request.urlopen(req, timeout=10, context=kobis_ssl_context) as response:
            data = json.loads(response.read().decode('utf-8'))
            if "movieInfoResult" in data and "movieInfo" in data["movieInfoResult"]:
                info = data["movieInfoResult"]["movieInfo"]
                detail["runtime"] = int(info.get("showTm", 0)) if info.get("showTm") else None
                open_dt = info.get("openDt")
                if not open_dt or not open_dt.strip():
                    detail["release_date"] = None
                elif len(open_dt) == 8:
                    detail["release_date"] = f"{open_dt[:4]}-{open_dt[4:6]}-{open_dt[6:]}"
                else:
                    detail["release_date"] = open_dt
                    
                detail["title_en"] = info.get("movieNmEn")
                detail["title_og"] = info.get("movieNmOg")
                detail["prdt_year"] = info.get("prdtYear")
                
                genres = [g.get("genreNm") for g in info.get("genres", [])]
                detail["genre"] = ", ".join(genres) if genres else None
                
                audits = info.get("audits", [])
                if audits:
                    detail["rating"] = simplify_rating(audits[0].get("watchGradeNm"))
                
                directors = [d.get("peopleNm") for d in info.get("directors", [])]
                detail["director"] = ", ".join(directors) if directors else None
                
                actors = [a.get("peopleNm") for a in info.get("actors", [])][:4]
                detail["actors"] = ", ".join(actors) if actors else None
                
                # Check for Indie/Art in API
                type_nm = info.get("typeNm", "")
                if "독립" in type_nm or "예술" in type_nm:
                    detail["is_indie"] = True
                if detail["genre"] and ("독립" in detail["genre"] or "예술" in detail["genre"]):
                    detail["is_indie"] = True
    except Exception as e:
        print(f"OpenAPI Error for movie {movie_cd}: {e}")

    # 2. Web Scraping
    scrap_url = "https://www.kobis.or.kr/kobis/business/mast/mvie/searchMovieDtl.do"
    encoded_data = urllib.parse.urlencode({"code": movie_cd}).encode("utf-8")
    req = urllib.request.Request(scrap_url, data=encoded_data)
    try:
        time.sleep(0.3)
        with urllib.request.urlopen(req, timeout=10, context=kobis_ssl_context) as response:
            html = response.read().decode("utf-8")
            soup = BeautifulSoup(html, "html.parser")
            
            info_text = soup.get_text()
            if "예술영화" in info_text or "독립영화" in info_text:
                detail["is_indie"] = True

            for dt, dd in zip(soup.select('dl.ovf dt'), soup.select('dl.ovf dd')):
                if '재개봉일' in dt.text:
                    dates_str = dd.text.strip()
                    if dates_str and dates_str != '해당정보없음':
                        dates = [d.strip() for d in dates_str.split(',')]
                        valid_dates = [d for d in dates if len(d) == 10 and d.startswith('20')]
                        if valid_dates:
                            detail["rerelease_date"] = max(valid_dates)
                    break

            poster_img = soup.select_one("a.fl.thumb img")
            if poster_img and poster_img.get("src"):
                src = poster_img["src"]
                # KOBIS 기본 이미지(예: noimage289.jpg)인 경우 크롤링 무시
                if "noimage" not in src.lower() and "no_image" not in src.lower():
                    raw_url = "https://www.kobis.or.kr" + src
                    raw_url = raw_url.replace("thumb_x192/thn_", "")
                    
                    local_path = f"static/posters/{movie_cd}.webp"
                    if not os.path.exists(local_path):
                        try:
                            os.makedirs("static/posters", exist_ok=True)
                            p_req = urllib.request.Request(raw_url, headers={'User-Agent': 'Mozilla/5.0'})
                            with urllib.request.urlopen(p_req, timeout=10) as p_res:
                                img_data = p_res.read()
                                img = Image.open(BytesIO(img_data))
                                img.thumbnail((500, 750))
                                img.save(local_path, "WEBP", quality=80)
                        except Exception as e:
                            print(f"Failed to download/convert poster for {movie_cd}: {e}")
                    
                    if os.path.exists(local_path):
                        detail["poster_url"] = f"/static/posters/{movie_cd}.webp"
                
            synopsis_el = soup.select_one("p.desc_info")
            if synopsis_el:
                detail["synopsis"] = synopsis_el.get_text(strip=True)
                
    except Exception as e:
        print(f"Scraping Error for movie {movie_cd}: {e}")
        
    # 2.5 KMDB Info (Supplement missing info)
    kmdb_info = fetch_kmdb_info(
        title, 
        detail.get("release_date"), 
        detail.get("director"), 
        movie_cd,
        detail.get("title_en"),
        detail.get("title_og"),
        detail.get("prdt_year")
    )
    
    if not detail["runtime"] and kmdb_info.get("runtime"):
        detail["runtime"] = kmdb_info["runtime"]
    if not detail["rating"] and kmdb_info.get("rating"):
        detail["rating"] = kmdb_info["rating"]
    if not detail["genre"] and kmdb_info.get("genre"):
        detail["genre"] = kmdb_info["genre"]
    if not detail["release_date"] and kmdb_info.get("release_date"):
        detail["release_date"] = kmdb_info["release_date"]
    if not detail["director"] and kmdb_info.get("directors"):
        detail["director"] = kmdb_info["directors"]
    if not detail["actors"] and kmdb_info.get("actors"):
        detail["actors"] = kmdb_info["actors"]
    if not detail["synopsis"] and kmdb_info.get("synopsis"):
        detail["synopsis"] = kmdb_info["synopsis"]
    if not detail["trailer_url"] and kmdb_info.get("trailer_url"):
        detail["trailer_url"] = kmdb_info["trailer_url"]
        
    if not detail["poster_url"] and kmdb_info.get("poster_url"):
        raw_url = kmdb_info["poster_url"]
        local_path = f"static/posters/{movie_cd}.webp"
        if not os.path.exists(local_path):
            try:
                os.makedirs("static/posters", exist_ok=True)
                p_req = urllib.request.Request(raw_url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(p_req, timeout=10) as p_res:
                    img_data = p_res.read()
                    img = Image.open(BytesIO(img_data))
                    if img.mode != 'RGB':
                        img = img.convert('RGB')
                    img.thumbnail((500, 750))
                    img.save(local_path, "WEBP", quality=80)
            except Exception as e:
                print(f"Failed to download/convert KMDB poster for {movie_cd}: {e}")
        
        if os.path.exists(local_path):
            detail["poster_url"] = f"/static/posters/{movie_cd}.webp"
        else:
            detail["poster_url"] = raw_url

    # 3. TMDB Info (Fallback for NULLs & Trailer)
    tmdb_info = fetch_tmdb_info(
        title, 
        detail["release_date"], 
        detail.get("director"),
        detail.get("title_en"),
        detail.get("title_og"),
        detail.get("prdt_year")
    )
    if not detail.get("trailer_url") and tmdb_info.get("trailer_url"):
        detail["trailer_url"] = tmdb_info.get("trailer_url")
    
    if not detail["poster_url"] and tmdb_info.get("poster_url"):
        raw_url = tmdb_info["poster_url"]
        local_path = f"static/posters/{movie_cd}.webp"
        if not os.path.exists(local_path):
            try:
                os.makedirs("static/posters", exist_ok=True)
                p_req = urllib.request.Request(raw_url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(p_req, timeout=10) as p_res:
                    img_data = p_res.read()
                    img = Image.open(BytesIO(img_data))
                    img.thumbnail((500, 750))
                    img.save(local_path, "WEBP", quality=80)
            except Exception as e:
                print(f"Failed to download/convert TMDB poster for {movie_cd}: {e}")
        
        if os.path.exists(local_path):
            detail["poster_url"] = f"/static/posters/{movie_cd}.webp"
        else:
            detail["poster_url"] = raw_url
        
    if not detail["synopsis"] and tmdb_info.get("synopsis"):
        detail["synopsis"] = tmdb_info["synopsis"]

    return detail
