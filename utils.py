def simplify_rating(rating_str):
    if not rating_str: return None
    if "전체" in rating_str or "ALL" in rating_str: return "ALL"
    if "12세" in rating_str: return "12+"
    if "15세" in rating_str or "고등학생" in rating_str: return "15+"
    if "청소년" in rating_str or "18세" in rating_str or "19세" in rating_str or "연소자" in rating_str or "국민학생" in rating_str: 
        return "19+"
    return rating_str

def extract_special_formats(movie_name, screen_name):
    special_formats = set()
    combined = (movie_name + " " + screen_name).upper()
    if "IMAX" in combined: special_formats.add("IMAX")
    if "4DX" in combined: special_formats.add("4DX")
    if "SCREENX" in combined or "SCREEN X" in combined: special_formats.add("ScreenX")
    
    has_dolby = "DOLBY" in combined or "돌비" in combined
    has_atmos = "ATMOS" in combined or "애트모스" in combined
    if has_dolby and has_atmos:
        special_formats.add("Dolby Atmos")
    elif has_dolby:
        special_formats.add("Dolby Cinema")
    elif has_atmos:
        special_formats.add("Dolby Atmos")
        
    return list(special_formats)
