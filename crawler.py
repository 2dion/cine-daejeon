import html
from api_client import post_json
from utils import extract_special_formats

def crawl_movies(date_str):
    widearea_cd = "0105013" # 대전광역시 코드
    
    basarea_url = "https://www.kobis.or.kr/kobis/business/mast/thea/findBasareaCdList.do"
    basarea_res = post_json(basarea_url, {"sWideareaCd": widearea_cd})
    basarea_list = basarea_res.get("basareaCdList", [])

    movie_data_list = []
    has_schedules = False

    for basarea in basarea_list:
        basarea_cd = basarea["cd"]
        
        thea_url = "https://www.kobis.or.kr/kobis/business/mast/thea/findTheaCdList.do"
        thea_res = post_json(thea_url, {"sWideareaCd": widearea_cd, "sBasareaCd": basarea_cd})
        thea_list = thea_res.get("theaCdList", [])
        
        for thea in thea_list:
            thea_cd = thea["cd"]
            cinema_name = thea["cdNm"]
            
            schedule_url = "https://www.kobis.or.kr/kobis/business/mast/thea/findSchedule.do"
            schedule_res = post_json(schedule_url, {"theaCd": thea_cd, "showDt": date_str})
            schedules = schedule_res.get("schedule", [])
            
            if schedules:
                has_schedules = True
                
            for schedule in schedules:
                screen_name = schedule.get("scrnNm", "")
                movie_name = html.unescape(schedule.get("movieNm", ""))
                movie_cd = schedule.get("movieCd", "")
                show_tm = schedule.get("showTm", "")
                
                times = []
                if show_tm:
                    for t in show_tm.split(","):
                        if len(t) == 4:
                            times.append(f"{t[:2]}:{t[2:]}")
                        else:
                            times.append(t)
                
                special_formats = extract_special_formats(movie_name, screen_name)

                data_dict = {
                    'theater_name': cinema_name, 
                    'title': movie_name,
                    'movie_cd': movie_cd,
                    'screen': screen_name, 
                    'start_times': times,
                    'special_formats': special_formats,
                    'date_str': date_str
                }
                
                movie_data_list.append(data_dict)
                
    return movie_data_list, has_schedules
