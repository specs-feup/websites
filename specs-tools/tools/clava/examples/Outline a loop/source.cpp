void demo(double *a, double *b, int n) {
  for (int i = 0; i < n; i++) {
    a[i] = b[i] * 2.0;
  }
  for (int j = 1; j < n; j++) {
    a[j] = a[j - 1] + b[j];
  }
}
int main() { double a[10], b[10] = {1}; demo(a, b, 10); return 0; }
