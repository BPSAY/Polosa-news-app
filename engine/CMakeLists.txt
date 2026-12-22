cmake_minimum_required(VERSION 3.16)
project(polosa_engine CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

include_directories(${CMAKE_CURRENT_SOURCE_DIR}/third_party)
include_directories(${CMAKE_CURRENT_SOURCE_DIR}/src)

find_package(Threads REQUIRED)

add_executable(polosa-engine src/main.cpp)
target_link_libraries(polosa-engine PRIVATE Threads::Threads)

enable_testing()
add_executable(engine_tests tests/test_engine.cpp)
target_link_libraries(engine_tests PRIVATE Threads::Threads)
add_test(NAME engine_tests COMMAND engine_tests)
