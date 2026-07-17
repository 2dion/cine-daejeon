import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
import DOMPurify from 'dompurify';
import './App.css';

const API_BASE_URL = import.meta.env.VITE_API_URL !== undefined ? import.meta.env.VITE_API_URL : (import.meta.env.DEV ? 'http://localhost:8000' : 'https://api.2dion.com');
const DEFAULT_MAP_CENTER = [36.3504, 127.3848];

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

const MapUpdater = ({ center, layoutDependency }) => {
  const map = useMap();
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      map.invalidateSize(true);
      if (center) {
        if (window.innerWidth <= 768) {
          const targetPoint = map.project(center, map.getZoom());
          targetPoint.y += window.innerHeight * 0.2;
          const offsetCenter = map.unproject(targetPoint, map.getZoom());
          map.flyTo(offsetCenter, map.getZoom(), { duration: 0.5 });
        } else {
          map.flyTo(center, map.getZoom(), { duration: 0.5 });
        }
      }
    }, 100);
    return () => clearTimeout(timeoutId);
  }, [center[0], center[1], layoutDependency, map]);
  return null;
};

const LocationControl = ({ onClick }) => {
  const map = useMap();
  useEffect(() => {
    const customControl = L.control({ position: 'topleft' });
    customControl.onAdd = function () {
      const div = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
      const a = L.DomUtil.create('a', 'location-control-button');
      a.innerHTML = '📍';
      a.href = '#';
      a.title = '내 위치';
      a.setAttribute('role', 'button');
      
      L.DomEvent.on(a, 'click', function (e) {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        onClick();
      });
      div.appendChild(a);
      return div;
    };
    customControl.addTo(map);
    return () => customControl.remove();
  }, [map, onClick]);
  return null;
};

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

const formatDistance = (km) => {
  if (km < 1) return Math.round(km * 1000) + 'm';
  return km.toFixed(1) + 'km';
};

const formatBaseTime = (date) => {
  if (!date) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min} 기준`;
};

const Tags = ({ movie }) => (
  <>
    <span className="tag">{movie.duration}</span>
    <span className="tag">{movie.rating}</span>
    {movie.genres && movie.genres.map((g, i) => <span key={`genre-${i}`} className="tag">{g}</span>)}
    {movie.formats && movie.formats.map((f, i) => <span key={`format-${i}`} className="tag black">{f}</span>)}
    {movie.rerelease_date && <span className="tag" style={{ backgroundColor: '#2e7d32', color: '#fff', border: 'none' }}>재개봉</span>}
  </>
);

const useHorizontalScroll = (deps = []) => {
  const scrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 0);
      setCanScrollRight(Math.ceil(scrollLeft + clientWidth) < scrollWidth);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, deps);

  const events = {
    onScroll: checkScroll,
    onMouseDown: (e) => {
      setIsDragging(true);
      setStartX(e.pageX - scrollRef.current.offsetLeft);
      setScrollLeft(scrollRef.current.scrollLeft);
    },
    onMouseLeave: () => setIsDragging(false),
    onMouseUp: () => setIsDragging(false),
    onMouseMove: (e) => {
      if (!isDragging) return;
      e.preventDefault();
      const x = e.pageX - scrollRef.current.offsetLeft;
      const walk = (x - startX) * 2;
      if (scrollRef.current) scrollRef.current.scrollLeft = scrollLeft - walk;
    }
  };

  return { scrollRef, canScrollLeft, canScrollRight, isDragging, events };
};

const TimeSlotList = ({ schedules, baseTime }) => {
  const sortedSchedules = useMemo(() => {
    if (!schedules) return [];
    if (!baseTime) return schedules;
    const now = baseTime.getTime();
    const upcoming = [];
    const past = [];
    schedules.forEach(s => {
      if (s.timestamp && new Date(s.timestamp).getTime() < now) past.push(s);
      else upcoming.push(s);
    });
    return [...upcoming, ...past];
  }, [schedules, baseTime]);

  const { scrollRef, canScrollLeft, canScrollRight, isDragging, events } = useHorizontalScroll([sortedSchedules]);
  
  if (!sortedSchedules || sortedSchedules.length === 0) return (
    <div className="no-schedules" style={{ animation: 'fadeInUp 0.4s ease backwards' }}>
      오늘 상영 일정이 없습니다.
    </div>
  );

  return (
    <div className="time-slots-wrapper">
      <div className={`scroll-indicator left ${canScrollLeft ? 'visible' : ''}`}>&larr;</div>
      <div 
        className={`time-slots ${isDragging ? 'dragging' : ''}`}
        ref={scrollRef} 
        {...events}
      >
        {sortedSchedules.map((s, idx) => {
          const isPast = baseTime && s.timestamp && new Date(s.timestamp).getTime() < baseTime.getTime();
          return (
            <div key={idx} className={`time-slot ${isPast ? 'past-schedule' : ''}`}>
              <div className="time-row">
                {isPast && <span className="sr-only">상영종료 </span>}
                {isPast ? (
                  <span className="time">{s.time}</span>
                ) : s.booking_url ? (
                  <a href={s.booking_url} target="_blank" rel="noopener noreferrer" className="time booking-link" onClick={(e) => e.stopPropagation()} title="예매하기">{s.time}</a>
                ) : (
                  <span className="time">{s.time}</span>
                )}
                {s.is_dubbed && <span className="dubbed">더빙</span>}
                {s.format_tags && s.format_tags.map((f, fi) => <span key={fi} className="format">{f}</span>)}
              </div>
              <span className="theater">{s.theater}</span>
            </div>
          );
        })}
      </div>
      <div className={`scroll-indicator right ${canScrollRight ? 'visible' : ''}`}>&rarr;</div>
    </div>
  );
};

// 동적으로 날짜 탭 생성 (오늘부터 10일)
const getUpcomingDates = () => {
  const dates = [];
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  for(let i=0; i<10; i++){
    const d = new Date();
    d.setDate(d.getDate() + i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    dates.push({
      monthDay: `${d.getMonth()+1}-${d.getDate()}`,
      dayOfWeek: `(${days[d.getDay()]})`,
      val: `${year}${month}${day}`
    });
  }
  return dates;
};

const DateTabList = ({ activeDate, onDateChange }) => {
  const dates = useMemo(() => getUpcomingDates(), []);
  const { scrollRef, canScrollLeft, canScrollRight, isDragging, events } = useHorizontalScroll([dates]);

  return (
    <div className="date-tabs-wrapper">
      <div className={`scroll-indicator left ${canScrollLeft ? 'visible' : ''}`}>&larr;</div>
      <div 
        className={`date-tabs ${isDragging ? 'dragging' : ''}`}
        ref={scrollRef} 
        {...events}
      >
        {dates.map((date, idx) => (
          <div 
            key={idx} 
            className={`date-tab ${activeDate === date.val ? 'active' : ''}`}
            onClick={() => {
                if(!isDragging && onDateChange) onDateChange(date.val);
            }}
          >
            <span className="date-month-day">{date.monthDay}</span>
            <span className="date-day-of-week">{date.dayOfWeek}</span>
          </div>
        ))}
      </div>
      <div className={`scroll-indicator right ${canScrollRight ? 'visible' : ''}`}>&rarr;</div>
    </div>
  );
};

const VerticalScrollWrapper = ({ children, className = "" }) => {
  const scrollRef = useRef(null);
  const [canScrollTop, setCanScrollTop] = useState(false);
  const [canScrollBottom, setCanScrollBottom] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  const checkScroll = () => {
    if (scrollRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      setCanScrollTop(scrollTop > 0);
      setCanScrollBottom(scrollTop + clientHeight < scrollHeight - 1);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [children]);

  const handleMouseDown = (e) => {
    setIsDragging(true);
    setStartY(e.pageY - scrollRef.current.offsetTop);
    setScrollTop(scrollRef.current.scrollTop);
  };

  const handleMouseLeave = () => setIsDragging(false);
  const handleMouseUp = () => setIsDragging(false);
  const handleMouseMove = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const y = e.pageY - scrollRef.current.offsetTop;
    const walk = (y - startY) * 2;
    scrollRef.current.scrollTop = scrollTop - walk;
  };

  return (
    <div className={`scroll-wrapper-y ${className}`}>
      <div className={`scroll-indicator-y top ${canScrollTop ? 'visible' : ''}`}>&uarr;</div>
      <div 
        className={`scroll-content-y hide-scrollbar ${isDragging ? 'dragging' : ''}`}
        ref={scrollRef}
        onScroll={checkScroll}
        onMouseDown={handleMouseDown}
        onMouseLeave={handleMouseLeave}
        onMouseUp={handleMouseUp}
        onMouseMove={handleMouseMove}
      >
        {children}
      </div>
      <div className={`scroll-indicator-y bottom ${canScrollBottom ? 'visible' : ''}`}>&darr;</div>
    </div>
  );
};

const ScheduleView = ({ movies, filterDistrict, setFilterDistrict, baseTime, onOpenModal }) => {
  const filters = ['전체', '유성구', '서구', '대덕구', '동구', '중구'];

  const handleFilterClick = (f) => {
    setFilterDistrict(f);
  };

  const filteredMovies = useMemo(() => {
    let result = movies;
    if (filterDistrict !== '전체') {
      result = movies.map(m => {
         const fs = m.schedules.filter(s => s.theater_district === filterDistrict);
         return { ...m, schedules: fs };
      }).filter(m => m.schedules.length > 0);
    }
    return result;
  }, [movies, filterDistrict]);

  return (
    <div className="view-container">
      <div className="filters-container">
        <div className="filters">
          {filters.map(f => (
            <button 
              key={f} 
              className={filterDistrict === f ? 'active' : ''} 
              onClick={() => handleFilterClick(f)}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="base-time">
          {formatBaseTime(baseTime)}
        </div>
      </div>

      <div className="schedule-list">
        {filteredMovies.length > 0 ? filteredMovies.map((m, idx) => (
          <div key={m.title} className="movie-card" style={{ animationDelay: `${idx * 0.05}s` }}>
            <div className="poster-wrapper" onClick={() => onOpenModal(m)}>
              {m.poster ? (
                <>
                  <img 
                    src={m.poster} 
                    alt={m.title} 
                    fetchPriority={idx < 2 ? 'high' : 'auto'} 
                    loading="lazy" 
                    onError={(e) => {
                      e.target.style.display = 'none';
                      if (e.target.nextElementSibling) {
                        e.target.nextElementSibling.style.display = 'flex';
                      }
                    }}
                  />
                  <div className="poster-placeholder" style={{ display: 'none' }}>
                    <span>{m.title}</span>
                  </div>
                </>
              ) : (
                <div className="poster-placeholder">
                  <span>{m.title}</span>
                </div>
              )}
            </div>
            
            {/* Desktop Only Details */}
            <div className="movie-info desktop-only">
              <h2 className="movie-title">{m.title}</h2>
              <div className="movie-meta">
                <Tags movie={m} />
              </div>
              {(m.director || m.actors) && (
                <div className="movie-cast">
                  {m.director && <div><strong>감독:</strong> {m.director}</div>}
                  {m.actors && <div><strong>출연:</strong> {m.actors}</div>}
                </div>
              )}
              <div className="movie-desc card-desc" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(m.desc) }}></div>
              <TimeSlotList schedules={m.schedules} baseTime={baseTime} />
            </div>

            {/* Mobile Only Title */}
            <div className="movie-grid-title mobile-only" onClick={() => onOpenModal(m)}>{m.title}</div>
          </div>
        )) : (
          <div className="empty-state">
            <div className="empty-state-icon">🍿</div>
            <h3>조건에 맞는 영화가 없어요</h3>
            <p>선택하신 날짜나 조건에 상영 중인 영화가 없습니다.<br/>다른 조건을 선택해 보세요.</p>
          </div>
        )}
      </div>
    </div>
  );
};

const MapView = ({ theaters, baseTime }) => {
  const [mapDate, setMapDate] = useState(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  });
  const [selectedTheaterId, setSelectedTheaterId] = useState(null);
  const [mapCenter, setMapCenter] = useState(DEFAULT_MAP_CENTER); 
  const [userLocation, setUserLocation] = useState(null);
  const [theaterSchedules, setTheaterSchedules] = useState([]);

  const sortedTheaterSchedules = useMemo(() => {
    if (!theaterSchedules) return [];
    if (!baseTime) return theaterSchedules;
    const now = baseTime.getTime();
    const upcoming = [];
    const past = [];
    theaterSchedules.forEach(s => {
      if (s.timestamp && new Date(s.timestamp).getTime() < now) past.push(s);
      else upcoming.push(s);
    });
    return [...upcoming, ...past];
  }, [theaterSchedules, baseTime]);

  const sortedTheaters = useMemo(() => {
    if (!userLocation) return theaters;
    return [...theaters].map(t => {
      const distance = calculateDistance(userLocation[0], userLocation[1], t.lat, t.lng);
      return { ...t, rawDist: distance, displayDist: formatDistance(distance) };
    }).sort((a, b) => a.rawDist - b.rawDist);
  }, [userLocation, theaters]);

  const fetchCurrentLocation = (isManualClick = false) => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const loc = [position.coords.latitude, position.coords.longitude];
          setUserLocation(loc);
          setMapCenter(loc); 
        },
        (error) => {
          console.error("위치 획득 실패 (대전 시청 유지):", error);
          if (isManualClick) {
            alert("위치 정보를 가져올 수 없습니다. 브라우저 설정을 확인해주세요.");
          }
        },
        { timeout: 5000 }
      );
    } else if (isManualClick) {
      alert("현재 브라우저에서는 위치 정보를 지원하지 않습니다.");
    }
  };

  useEffect(() => {
    fetchCurrentLocation(false);
  }, []);

  const fetchSchedulesForTheater = async (tid, date) => {
    try {
        const res = await fetch(`${API_BASE_URL}/api/theaters/${tid}/schedules?date=${date}`);
        const data = await res.json();
        setTheaterSchedules(data);
    } catch(e) {
        console.error(e);
    }
  };

  const handleTheaterClick = (t) => {
    setSelectedTheaterId(t.id);
    setMapCenter([t.lat, t.lng]);
    fetchSchedulesForTheater(t.id, mapDate);
  };

  useEffect(() => {
      if(selectedTheaterId) {
          fetchSchedulesForTheater(selectedTheaterId, mapDate);
      }
  }, [mapDate]);

  return (
    <div id="map" className="view active">
      <div className="map-view-container">
        <div className="theater-list">
          <VerticalScrollWrapper>
            <div className="theater-list-container">
              {sortedTheaters.map((t) => (
                <div
                  key={t.id}
                  className={`theater-item ${t.id === selectedTheaterId ? 'active' : ''}`}
                  onClick={() => handleTheaterClick(t)}
                >
                  <div className="theater-name">{t.name}</div>
                  <div className="theater-dist">{t.displayDist ? `${t.displayDist} · ${t.address.split(' ')[1]} ${t.address.split(' ')[2]}` : t.address}</div>
                </div>
              ))}
            </div>
          </VerticalScrollWrapper>
        </div>

        {selectedTheaterId && (
          <div className="theater-detail">
            <VerticalScrollWrapper>
              <div className="theater-detail-content">
                <div className="theater-detail-header">
                  <div className="theater-detail-title-wrapper">
                    <button className="btn-back mobile-only" onClick={() => setSelectedTheaterId(null)}>
                      &lt;
                    </button>
                    <h3>{sortedTheaters.find(t => t.id === selectedTheaterId)?.name}</h3>
                  </div>
                  <p>{sortedTheaters.find(t => t.id === selectedTheaterId)?.address}</p>
                </div>
                <div className="parking-info">
                  {sortedTheaters.find(t => t.id === selectedTheaterId)?.parking_info || '주차 정보 없음'}
                </div>
                <DateTabList activeDate={mapDate} onDateChange={setMapDate} />
                <div className="theater-schedule-list">
                  {sortedTheaterSchedules.length > 0 ? sortedTheaterSchedules.map((s, idx) => {
                    const isPast = baseTime && s.timestamp && new Date(s.timestamp).getTime() < baseTime.getTime();
                    const currentTheater = sortedTheaters.find(t => t.id === selectedTheaterId);
                    return (
                      <div key={idx} className={`theater-schedule-item ${isPast ? 'past-schedule' : ''}`}>
                        {isPast && <span className="sr-only">상영종료 </span>}
                        {isPast ? (
                          <span className="time">{s.time}</span>
                        ) : currentTheater?.booking_url ? (
                          <a href={currentTheater.booking_url} target="_blank" rel="noopener noreferrer" className="time booking-link" title="예매하기">{s.time}</a>
                        ) : (
                          <span className="time">{s.time}</span>
                        )}
                        <span className="title">{s.title}</span>
                        {s.is_dubbed && <span className="dubbed">더빙</span>}
                        {s.format_tags && s.format_tags.map((f, fi) => <span key={fi} className="format">{f}</span>)}
                      </div>
                    );
                  }) : (
                    <div className="empty-state">
                      <div className="empty-state-icon">🍿</div>
                      <h3>상영 일정이 없어요</h3>
                      <p>해당 날짜에 극장 상영 일정이 없습니다.<br/>다른 날짜를 선택해 보세요.</p>
                    </div>
                  )}
                </div>
              </div>
            </VerticalScrollWrapper>
          </div>
        )}

        <div className="map-container">
          <MapContainer center={mapCenter} zoom={14} className="map-full" attributionControl={false}>
            <LocationControl onClick={() => fetchCurrentLocation(true)} />
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <MapUpdater center={mapCenter} layoutDependency={selectedTheaterId} />
            {sortedTheaters.map((t) => (
              <Marker key={t.id} position={[t.lat, t.lng]} eventHandlers={{ click: () => handleTheaterClick(t) }} />
            ))}
            {userLocation ? (
              <Marker position={userLocation}></Marker>
            ) : (
              <Marker position={DEFAULT_MAP_CENTER}></Marker>
            )}
          </MapContainer>
        </div>
      </div>
    </div>
  );
};

const MoviesView = ({ movies, onOpenModal, movieFilter, setMovieFilter }) => {
  const filters = ['전체', '특별관', '독립 / 예술', '상영 예정', '재개봉'];

  const handleFilterClick = (f) => {
    setMovieFilter(f);
  };

  const filteredMovies = useMemo(() => {
    let result = movies;
    if (movieFilter === '특별관') {
      result = movies.filter(m => m.formats && m.formats.length > 0);
    } else if (movieFilter === '독립 / 예술') {
      result = movies.filter(m => m.is_indie);
    } else if (movieFilter === '상영 예정') {
      result = movies.filter(m => m.is_upcoming);
    } else if (movieFilter === '재개봉') {
      result = movies.filter(m => m.rerelease_date);
    }
    // 영화 탭에서는 제목 가나다순으로 정렬하여 날짜 변경시에도 순서가 유지되도록 함
    return [...result].sort((a, b) => a.title.localeCompare(b.title, 'ko-KR'));
  }, [movies, movieFilter]);

  return (
    <div id="movies" className="view active">
      <div className="filters">
        {filters.map(f => (
          <button 
            key={f} 
            className={movieFilter === f ? 'active' : ''}
            onClick={() => handleFilterClick(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="movies-grid">
        {filteredMovies.length > 0 ? filteredMovies.map((m, idx) => (
          <div key={m.title} className="movie-poster-item" style={{ animationDelay: `${idx * 0.05}s` }} onClick={() => onOpenModal(m)}>
            {m.poster ? (
              <>
                <img 
                  src={m.poster} 
                  alt={m.title} 
                  className="movie-grid-poster" 
                  fetchPriority={idx < 4 ? 'high' : 'auto'} 
                  loading={idx < 8 ? 'eager' : 'lazy'} 
                  onError={(e) => {
                    e.target.style.display = 'none';
                    if (e.target.nextElementSibling) {
                      e.target.nextElementSibling.style.display = 'flex';
                    }
                  }}
                />
                <div className="poster-placeholder movie-grid-poster" style={{ display: 'none' }}>
                  <span>{m.title}</span>
                </div>
              </>
            ) : (
              <div className="poster-placeholder movie-grid-poster">
                <span>{m.title}</span>
              </div>
            )}
            <div className="movie-grid-title">{m.title}</div>
          </div>
        )) : (
          <div className="empty-state">
            <div className="empty-state-icon">🍿</div>
            <h3>상영 예정작이 없어요</h3>
            <p>선택하신 날짜에 상영 중인 영화가 없습니다.<br/>다른 날짜를 선택해 보세요.</p>
          </div>
        )}
      </div>
    </div>
  );
};

const renderTrailer = (url) => {
  if (url.includes('kmdb.or.kr') && url.includes('pFileNm=')) {
    const filename = url.split('pFileNm=')[1];
    const mp4Url = `https://www.kmdb.or.kr/trailer/play/${filename}`;
    return (
      <video width="100%" height="100%" controls controlsList="nodownload">
        <source src={mp4Url} type="video/mp4" />
        브라우저가 비디오 태그를 지원하지 않습니다.
      </video>
    );
  } else if (url.endsWith('.mp4')) {
    return (
      <video width="100%" height="100%" controls controlsList="nodownload">
        <source src={url} type="video/mp4" />
      </video>
    );
  } else {
    return (
      <iframe 
        width="100%" 
        height="100%" 
        src={url.replace("watch?v=", "embed/")} 
        frameBorder="0" 
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        allowFullScreen>
      </iframe>
    );
  }
};

const MovieModal = ({ movie, onClose, baseTime }) => {
  const getTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  };

  const [modalDate, setModalDate] = useState(getTodayStr());
  const [schedules, setSchedules] = useState(movie ? (movie.schedules || []) : []);

  useEffect(() => {
    if (!movie) return;
    const fetchSchedules = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/movies/${movie.id}/schedules?date=${modalDate}`);
        const data = await res.json();
        setSchedules(data);
      } catch (e) {
        console.error("Failed to load movie schedules", e);
      }
    };
    fetchSchedules();
  }, [modalDate, movie]);

  if (!movie) return null;

  return (
    <div className="modal-overlay active" onClick={(e) => {
      if (e.target.className.includes('modal-overlay')) onClose();
    }}>
      <div className="modal-content">
        <button className="modal-close" onClick={onClose}>✕</button>
        <h2 className="movie-title">{movie.title}</h2>
        <div className="movie-meta">
          <Tags movie={movie} />
        </div>
        <VerticalScrollWrapper className="modal-body-scroll">
          <div className="modal-inner">
            <div className="details">
              {(movie.release_date || movie.rerelease_date || movie.director || movie.actors) && (
                <div className="movie-cast">
                  {movie.release_date && <div><strong>개봉:</strong> {movie.release_date}</div>}
                  {movie.rerelease_date && <div><strong>재개봉:</strong> {movie.rerelease_date}</div>}
                  {movie.director && <div><strong>감독:</strong> {movie.director}</div>}
                  {movie.actors && <div><strong>출연:</strong> {movie.actors}</div>}
                </div>
              )}
              
              <div className="content-row">
                {movie.trailer_url ? (
                    <div className="trailer-placeholder">
                      {renderTrailer(movie.trailer_url)}
                    </div>
                ) : (
                    <div className="trailer-placeholder">
                      <span>예고편 정보가 없습니다.</span>
                    </div>
                )}
                <div className="movie-desc" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(movie.desc) }}></div>
              </div>
              
              <div className="modal-schedule-section">
                <DateTabList activeDate={modalDate} onDateChange={setModalDate} />
              </div>
              <TimeSlotList schedules={schedules} baseTime={baseTime} />
            </div>
          </div>
        </VerticalScrollWrapper>
      </div>
    </div>
  );
};

const NoticeModal = ({ onClose }) => {
  return (
    <div className="modal-overlay active" onClick={(e) => {
      if (e.target.className.includes('modal-overlay')) onClose();
    }}>
      <div className="modal-content notice-modal-content">
        <button className="modal-close" onClick={onClose}>✕</button>
        <h2 className="movie-title">사용자 고지 사항</h2>
        <VerticalScrollWrapper className="modal-body-scroll">
          <div className="notice-inner">
            <section className="notice-section">
              <h3>1. 상표권 및 저작권 안내</h3>
              <p className="notice-desc">시네 대전은 사용자에게 편리한 영화 상영 정보를 제공하기 위한 목적의 정보 안내 서비스입니다.</p>
              <ul className="notice-list">
                <li><strong>브랜드 상표권:</strong> 서비스 내에 표기된 IMAX, Dolby Cinema, ScreenX 등 특수 상영관 명칭 및 영화관 브랜드명은 각 해당 브랜드사의 등록 상표입니다. 본 서비스는 사용자에게 상영 방식과 장소를 안내하기 위한 '정보 전달' 목적으로만 해당 명칭을 사용하고 있습니다.</li>
                <li><strong>영화 정보 제공:</strong> 본 서비스에서 제공되는 영화 상세 정보(포스터, 줄거리, 예고편, 출연진 등) 및 상영 시간표는 영화진흥위원회(KOBIS), 한국영상자료원(KMDB), 그리고 TMDB 등의 공개 데이터를 기반으로 수집 및 가공된 정보입니다. 해당 영화 정보의 원본 저작권 및 권리는 각 원작자 및 원 제공처에 귀속됩니다.</li>
                <li>
                  <strong>TMDB API 고지:</strong> 본 서비스는 TMDB API를 활용하여 영화 상세 정보(줄거리, 포스터 이미지 등)를 제공받고 있습니다. 본 서비스는 TMDB API를 이용하지만, TMDB의 승인이나 보증을 받지는 않았습니다.
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center' }}>
                    <img 
                      src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" 
                      alt="TMDB Logo" 
                      style={{ height: '14px', display: 'block' }} 
                    />
                  </div>
                </li>
              </ul>
            </section>
            
            <section className="notice-section">
              <h3>2. 서비스 이용 면책 조항 및 정책</h3>
              <ul className="notice-list">
                <li><strong>상영 시간표 변동:</strong> 본 서비스에서 제공하는 상영 시간표는 실시간 데이터 처리 과정에서 지연이 발생할 수 있으며, 실제 극장의 상영 일정과 차이가 있을 수 있습니다. <strong>반드시 실제 예매 시 각 극장의 공식 홈페이지나 앱을 통해 정확한 상영 일정을 다시 한번 확인해 주시기 바랍니다.</strong></li>
                <li><strong>외부 링크 및 예매 책임:</strong> '예매하기' 버튼 등을 눌러 이동하는 페이지는 외부 공식 사이트입니다. 본 서비스는 예매처로의 연결만을 제공하며, 결제, 환불, 좌석 예약 등 실제 예매와 관련된 업무와 책임은 해당 예매 대행사 및 극장에 있습니다.</li>
                <li><strong>위치 정보 수집 방침:</strong> '내 위치' 기능 사용 시, 사용자의 현재 위치는 주변 영화관과의 거리 계산을 위해서만 기기 내에서 일시적으로 사용됩니다. <strong>사용자의 위치 정보는 서버에 저장되거나 외부로 절대 전송/공유되지 않습니다.</strong></li>
              </ul>
            </section>
            
            <section className="notice-section">
              <h3>3. 개인정보 및 접속 로그 정책</h3>
              <ul className="notice-list">
                <li><strong>직접적 개인정보 미저장:</strong> 본 서비스는 회원가입 과정이 없으며, 사용자의 이름, 연락처, 이메일 등 개인을 식별할 수 있는 어떠한 직접적인 개인정보도 수집하거나 데이터베이스에 저장하지 않습니다.</li>
                <li><strong>서버 접근 로그:</strong> 안정적인 서비스 운영, 비정상적인 접근 차단 및 보안 점검을 위하여 웹 서버 접속 시 사용자의 IP 주소가 포함된 접근 로그가 기록될 수 있습니다. 해당 로그는 영구적으로 보존되지 않으며, 서버 관리 정책에 따라 주기적으로 자동 삭제됩니다.</li>
                <li><strong>Vercel Analytics 수집:</strong> 서비스 이용 통계 분석 및 품질 개선을 위하여 Vercel Analytics를 사용하고 있으며, 이 과정에서 사용자의 접속 경로, 기기 유형, 국가 등의 비식별 정보가 수집될 수 있습니다.</li>
              </ul>
            </section>
          </div>
        </VerticalScrollWrapper>
      </div>
    </div>
  );
};

const SiteFooter = ({ onOpenNotice }) => (
  <footer className="site-footer">
    <div className="footer-content">
      <button className="btn-link" onClick={onOpenNotice}>사용자 고지 사항</button>
      <span className="divider">|</span>
      <a href="mailto:2dion.off@gmail.com" className="btn-link">이메일 문의</a>
    </div>
    <div className="footer-copyright">
      &copy; {new Date().getFullYear()} 시네 대전. All rights reserved.
    </div>
  </footer>
);

export default function CinemaLog() {
  const [activeTab, setActiveTab] = useState('schedule');
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  
  const [movies, setMovies] = useState([]);
  const [allMovies, setAllMovies] = useState([]);
  const [theaters, setTheaters] = useState([]);
  const [loading, setLoading] = useState(true);

  const [baseTime] = useState(new Date());

  const [filterDistrict, setFilterDistrict] = useState('전체');
  const [movieFilter, setMovieFilter] = useState('전체'); // 전체, 특별관, 독립 / 예술

  useEffect(() => {
    const fetchTheaters = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/theaters`);
        const data = await res.json();
        setTheaters(data);
      } catch (e) {
        console.error("Failed to load theaters", e);
      }
    };
    fetchTheaters();
  }, []);

  useEffect(() => {
    const fetchAllMovies = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/movies/all`);
        const data = await res.json();
        setAllMovies(data);
      } catch (e) {
        console.error("Failed to load all movies", e);
      }
    };
    fetchAllMovies();
  }, []);

  const handleOpenModal = (m, preserveSchedules = false) => {
    if (preserveSchedules) {
      setSelectedMovie(m);
    } else {
      const movieWithSchedules = movies.find(x => x.id === m.id);
      setSelectedMovie(movieWithSchedules || { ...m, schedules: [] });
    }
  };

  useEffect(() => {
    const fetchMovies = async () => {
      setLoading(true);
      try {
        let url = `${API_BASE_URL}/api/movies`;
        const res = await fetch(url);
        const data = await res.json();
        setMovies(data);
      } catch (e) {
        console.error("Failed to load movies", e);
      }
      setLoading(false);
    };
    fetchMovies();
  }, [filterDistrict, movieFilter, activeTab]);

  return (
    <>
      <header>
        <div className="logo">시네 대전</div>
        <nav>
          <a href="#" className={activeTab === 'schedule' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setActiveTab('schedule'); }}>오늘의 영화</a>
          <a href="#" className={activeTab === 'map' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setActiveTab('map'); }}>지도</a>
          <a href="#" className={activeTab === 'movies' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setActiveTab('movies'); }}>영화</a>
        </nav>
      </header>

      <main>
        {activeTab === 'schedule' && (
          <div className="search-bar-wrapper">
            <ScheduleView movies={movies} filterDistrict={filterDistrict} setFilterDistrict={setFilterDistrict} baseTime={baseTime} onOpenModal={handleOpenModal} />
          </div>
        )}
        {activeTab === 'map' && <MapView theaters={theaters} baseTime={baseTime} />}
        {activeTab === 'movies' && (
          <div className="search-bar-wrapper">
            <MoviesView movies={allMovies} onOpenModal={handleOpenModal} movieFilter={movieFilter} setMovieFilter={setMovieFilter} />
          </div>
        )}
      </main>

      <SiteFooter onOpenNotice={() => setShowNoticeModal(true)} />

      {selectedMovie && (
        <MovieModal 
            movie={selectedMovie} 
            onClose={() => setSelectedMovie(null)} 
            baseTime={baseTime}
        />
      )}

      {showNoticeModal && (
        <NoticeModal onClose={() => setShowNoticeModal(false)} />
      )}
    </>
  );
}
