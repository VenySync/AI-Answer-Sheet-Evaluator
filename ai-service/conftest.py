"""
pytest configuration for the AI service test suite.
"""
import pytest


def pytest_configure(config):
    config.addinivalue_line("markers", "integration: mark test as requiring real external services")
