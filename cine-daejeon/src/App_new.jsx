import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
import './App.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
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
  
  if (!sortedSchedules || sortedSchedules.length === 0) return <div className="no-schedules">오늘 상영 일정이 없습니다.</div>;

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
          <div key={idx} className="movie-card">
            <div className="poster-wrapper" onClick={() => onOpenModal(m)}>
              {m.poster ? (
                <img src={m.poster} alt={m.title} />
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
              <div className="movie-desc card-desc" dangerouslySetInnerHTML={{ __html: m.desc }}></div>
              <TimeSlotList schedules={m.schedules} baseTime={baseTime} />
            </div>

            {/* Mobile Only Title */}
            <div className="movie-grid-title mobile-only" onClick={() => onOpenModal(m)}>{m.title}</div>
          </div>
        )) : <div className="empty-message">해당 조건에 맞는 영화가 없습니다.</div>}
      </div>
    </div>
  );
};

const MapView = ({ theaters, activeDate, onDateChange, baseTime }) => {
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
    fetchSchedulesForTheater(t.id, activeDate);
  };

  useEffect(() => {
      if(selectedTheaterId) {
          fetchSchedulesForTheater(selectedTheaterId, activeDate);
      }
  }, [activeDate]);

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
                <DateTabList activeDate={activeDate} onDateChange={onDateChange} />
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
                  }) : <p className="empty-schedule-message">해당 날짜에 상영 일정이 없습니다.</p>}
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
  const filters = ['전체', '특별관', '독립 / 예술', '상영 예정'];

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
          <div key={idx} className="movie-poster-item" onClick={() => onOpenModal(m)}>
            {m.poster ? (
              <img src={m.poster} alt={m.title} className="movie-grid-poster" />
            ) : (
              <div className="poster-placeholder movie-grid-poster">
                <span>{m.title}</span>
              </div>
            )}
            <div className="movie-grid-title">{m.title}</div>
          </div>
        )) : <div className="empty-message">해당 조건에 맞는 영화가 없습니다.</div>}
      </div>
    </div>
  );
};

const MovieModal = ({ movie, onClose, activeDate, onDateChange, baseTime }) => {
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
              {(movie.director || movie.actors) && (
                <div className="movie-cast">
                  {movie.director && <div><strong>감독:</strong> {movie.director}</div>}
                  {movie.actors && <div><strong>출연:</strong> {movie.actors}</div>}
                </div>
              )}
              
              <div className="content-row">
                {movie.trailer_url ? (
                    <div className="trailer-placeholder">
                      <iframe 
                        width="100%" 
                        height="100%" 
                        src={movie.trailer_url.replace("watch?v=", "embed/")} 
                        frameBorder="0" 
                        allowFullScreen>
                      </iframe>
                    </div>
                ) : (
                    <div className="trailer-placeholder">
                      <span>예고편 정보가 없습니다.</span>
                    </div>
                )}
                <div className="movie-desc" dangerouslySetInnerHTML={{ __html: movie.desc }}></div>
              </div>
              
              <div className="modal-schedule-section">
                <DateTabList activeDate={activeDate} onDateChange={onDateChange} />
              </div>
              <TimeSlotList schedules={movie.schedules} baseTime={baseTime} />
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
              <h3>1. 상표권 및 저작권 관련 (식별적 공정 이용)</h3>
              <p className="notice-desc">서비스 운영 시 영화관 브랜드명이나 특수 상영관 명칭을 사용하면서 발생할 수 있는 상표권 분쟁을 방지하기 위한 원칙입니다.</p>
              <ul className="notice-list">
                <li><strong>식별적 공정 이용(Fair Use) 준수:</strong> IMAX, Dolby Cinema, ScreenX 등은 해당 브랜드사의 등록 상표입니다. 서비스 내에서 이를 표기할 때는 '홍보 목적의 디자인'이 아닌 '정보 전달을 위한 텍스트 칩(Text Chip)' 형태로 사용하여, 사용자가 해당 상영 방식이 무엇인지 식별하게 돕는 정보로서만 활용합니다.</li>
                <li><strong>로고 및 디자인 주의:</strong> 해당 브랜드의 공식 로고를 서비스 UI에 직접 삽입하는 것은 피하고, 명칭만 텍스트로 깔끔하게 노출하여 '독점적 권리 행사'가 아님을 간접적으로 나타내는 것이 좋습니다.</li>
              </ul>
            </section>
            
            <section className="notice-section">
              <h3>2. 사용자에게 고지해야 할 사항 (면책 및 정책)</h3>
              <p className="notice-desc">사용자가 오해하지 않도록 서비스 하단(Footer)이나 정보 안내 모달에 포함된 내용입니다.</p>
              <ul className="notice-list">
                <li><strong>상영 정보 실시간 변동 고지:</strong> "상영 시간표는 실시간으로 변동될 수 있으며, 실제 예매 시 반드시 각 극장 공식 홈페이지를 재확인하시기 바랍니다."와 같은 문구를 배치하여 데이터 지연에 따른 사용자 불편을 최소화합니다.</li>
                <li><strong>외부 예매처 책임 소재 명시:</strong> 사용자가 '예매하기' 버튼을 눌러 이동하는 페이지는 외부 사이트임을 명확히 합니다. "본 서비스는 정보를 연결하는 가이드 도구이며, 결제 및 예매 업무의 책임은 각 예매 대행사 및 극장에 있습니다."라는 면책 조항을 고지합니다.</li>
                <li><strong>위치 정보 이용 정책:</strong> "현재 위치는 영화관과의 거리 계산을 위해서만 일시적으로 사용하며, 서버에 저장하거나 외부로 공유하지 않습니다."</li>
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
      <a href="mailto:contact@daesiro.example.com" className="btn-link">이메일 문의</a>
    </div>
    <div className="footer-copyright">
      &copy; {new Date().getFullYear()} 대전 시네마 로그. All rights reserved.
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

  // Global filters
  const [activeDate, setActiveDate] = useState(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  });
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
        let url = `${API_BASE_URL}/api/movies?date=${activeDate}`;
        const res = await fetch(url);
        const data = await res.json();
        setMovies(data);
        
        // If a movie is selected in modal, update its schedule data
        if(selectedMovie) {
            const updatedMovie = data.find(m => m.id === selectedMovie.id);
            setSelectedMovie(updatedMovie || { ...selectedMovie, schedules: [] });
        }
      } catch (e) {
        console.error("Failed to load movies", e);
      }
      setLoading(false);
    };
    fetchMovies();
  }, [activeDate, filterDistrict, movieFilter, activeTab]);

  return (
    <>
      <header>
        <div className="logo">대전 시네마 로그</div>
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
        {activeTab === 'map' && <MapView theaters={theaters} activeDate={activeDate} onDateChange={setActiveDate} baseTime={baseTime} />}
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
            activeDate={activeDate}
            onDateChange={setActiveDate}
            baseTime={baseTime}
        />
      )}

      {showNoticeModal && (
        <NoticeModal onClose={() => setShowNoticeModal(false)} />
      )}
    </>
  );
}
