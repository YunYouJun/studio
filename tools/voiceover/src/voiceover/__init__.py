"""studio-voiceover: declarative local voiceover synthesis, alignment, and quality-gate toolkit."""

from .pipeline import build_project, check_manifest, validate_project
from .schema import ProjectSpec, load_project_spec, validate_spec

__all__ = [
    "ProjectSpec",
    "build_project",
    "check_manifest",
    "load_project_spec",
    "validate_project",
    "validate_spec",
]
__version__ = "0.1.0"
