public class Average {

    static double sum(double[] values) {
        double total = 0;
        for (double value : values) {
            total += value;
        }
        return total;
    }

    static double average(double[] values) {
        return sum(values) / values.length;
    }

    public static void main(String[] args) {
        double[] values = { 1, 2, 3, 4 };
        double result = average(values);
        System.out.println(result);
    }
}
