FROM gcc:13-bookworm

WORKDIR /app

COPY main.cpp .

RUN g++ -std=c++17 main.cpp -static-libstdc++ -static-libgcc -O2 -o server

EXPOSE 8080

CMD ["./server"]