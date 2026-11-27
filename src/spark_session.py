import os
import sys
from pathlib import Path
from pyspark.sql import SparkSession


def get_spark(app_name: str = "TrafikVeri", memory: str = "4g") -> SparkSession:
    """Windows uyumlu, .venv Python ve lokal HADOOP_HOME (winutils) ayarli ortak SparkSession."""
    os.environ["PYSPARK_PYTHON"] = sys.executable
    os.environ["PYSPARK_DRIVER_PYTHON"] = sys.executable

    project_root = Path(__file__).resolve().parents[1]
    hadoop_home = project_root / "tools" / "hadoop"
    hadoop_bin = hadoop_home / "bin"
    if (hadoop_bin / "winutils.exe").exists():
        os.environ["HADOOP_HOME"] = str(hadoop_home)
        os.environ["hadoop.home.dir"] = str(hadoop_home)
        if str(hadoop_bin) not in os.environ.get("PATH", ""):
            os.environ["PATH"] = f"{hadoop_bin}{os.pathsep}{os.environ.get('PATH', '')}"

    spark = (
        SparkSession.builder
        .appName(app_name)
        .master("local[*]")
        .config("spark.driver.memory", memory)
        .config("spark.sql.session.timeZone", "Europe/Istanbul")
        .config("spark.sql.adaptive.enabled", "true")
        .config("spark.driver.extraLibraryPath", str(hadoop_bin))
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("ERROR")
    return spark
