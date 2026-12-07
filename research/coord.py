"""Coordinate conversion helpers for the Offshore 48 research.

Lingshui (陵水) / Li'an (黎安) POI coordinates come from mixed sources:
  * Amap (高德) and Tencent Maps  -> GCJ-02
  * Baidu Maps                     -> BD-09
  * OpenStreetMap / Google (intl)  -> WGS-84

This module converts GCJ-02 and BD-09 back to WGS-84 so every POI can be
stored with a canonical WGS-84 lat/lng, while `raw` keeps the source value.

Reference for the out-of-China check: https://en.wikipedia.org/wiki/Restrictions_on_geographic_data_in_China
"""

import math

A = 6378245.0  # Krasovsky ellipsoid semi-major axis (m)
EE = 0.00669342162296594323  # first eccentricity squared


def _out_of_china(lng, lat):
    return not (72.004 <= lng <= 137.8347 and 0.8293 <= lat <= 55.8271)


def _transform_lat(x, y):
    ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
    ret += (20.0 * math.sin(y * math.pi) + 40.0 * math.sin(y / 3.0 * math.pi)) * 2.0 / 3.0
    ret += (160.0 * math.sin(y / 12.0 * math.pi) + 320.0 * math.sin(y * math.pi / 30.0)) * 2.0 / 3.0
    return ret


def _transform_lng(x, y):
    ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
    ret += (20.0 * math.sin(x * math.pi) + 40.0 * math.sin(x / 3.0 * math.pi)) * 2.0 / 3.0
    ret += (150.0 * math.sin(x / 12.0 * math.pi) + 300.0 * math.sin(x / 30.0 * math.pi)) * 2.0 / 3.0
    return ret


def _delta(lng, lat):
    dlat = _transform_lat(lng - 105.0, lat - 35.0)
    dlng = _transform_lng(lng - 105.0, lat - 35.0)
    radlat = lat / 180.0 * math.pi
    magic = math.sin(radlat)
    magic = 1 - EE * magic * magic
    sqrtmagic = math.sqrt(magic)
    dlat = (dlat * 180.0) / ((A * (1 - EE)) / (magic * sqrtmagic) * math.pi)
    dlng = (dlng * 180.0) / (A / sqrtmagic * math.cos(radlat) * math.pi)
    return dlng, dlat


def wgs84_to_gcj02(lng, lat):
    if _out_of_china(lng, lat):
        return lng, lat
    dlng, dlat = _delta(lng, lat)
    return lng + dlng, lat + dlat


def gcj02_to_wgs84(lng, lat):
    """Convert GCJ-02 (Amap / Tencent) back to WGS-84."""
    if _out_of_china(lng, lat):
        return lng, lat
    dlng, dlat = _delta(lng, lat)
    return lng - dlng, lat - dlat


def gcj02_to_bd09(lng, lat):
    z = math.sqrt(lng * lng + lat * lat) + 0.00002 * math.sin(lat * math.pi * 3000.0 / 180.0)
    theta = math.atan2(lat, lng) + 0.000003 * math.cos(lng * math.pi * 3000.0 / 180.0)
    return z * math.cos(theta) + 0.0065, z * math.sin(theta) + 0.006


def bd09_to_gcj02(lng, lat):
    x = lng - 0.0065
    y = lat - 0.006
    z = math.sqrt(x * x + y * y) - 0.00002 * math.sin(y * math.pi * 3000.0 / 180.0)
    theta = math.atan2(y, x) - 0.000003 * math.cos(x * math.pi * 3000.0 / 180.0)
    return z * math.cos(theta), z * math.sin(theta)


def bd09_to_wgs84(lng, lat):
    """Convert BD-09 (Baidu) back to WGS-84 via GCJ-02."""
    glng, glat = bd09_to_gcj02(lng, lat)
    return gcj02_to_wgs84(glng, glat)


def wgs84_to_bd09(lng, lat):
    glng, glat = wgs84_to_gcj02(lng, lat)
    return gcj02_to_bd09(glng, glat)


def to_wgs84(lng, lat, system):
    """Return (lng, lat) in WGS-84 for a raw pair with a given source system."""
    if system == "wgs84":
        return lng, lat
    if system == "gcj02":
        return gcj02_to_wgs84(lng, lat)
    if system == "bd09":
        return bd09_to_wgs84(lng, lat)
    raise ValueError(f"unknown coordinate system: {system}")


def haversine_m(lng1, lat1, lng2, lat2):
    """Great-circle distance in meters between two WGS-84 points."""
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


if __name__ == "__main__":
    # Self-test: Li'an town hall area (approximate GCJ-02) should be near WGS-84
    gcj = (110.041, 18.437)
    wgs = gcj02_to_wgs84(*gcj)
    print("gcj02 -> wgs84:", wgs)
    print("roundtrip:", wgs84_to_gcj02(*wgs))
    bd = (110.0475, 18.4435)
    print("bd09 -> wgs84:", bd09_to_wgs84(*bd))
    print("distance m:", haversine_m(*gcj, *wgs))
